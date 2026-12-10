import { and, count, desc, eq, isNull, lte, or, sql } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { payoutAccounts, walletLedgerEntries, walletTransactions, webhookEvents, withdrawals } from '../../db/schema.js'
import { env } from '../../config/env.js'
import { AppError } from '../../shared/errors.js'
import { logger } from '../../shared/logger.js'
import type { VerifiedPayoutEvent } from './payout/payout-provider.interface.js'
import { getPayoutProvider } from './payout/payout.service.js'
import { preparePayoutAccount } from './payout/payout-account.service.js'
import { getOrCreateWallet } from './wallet-access.service.js'
import type { WithdrawalQuery, WithdrawalRequest } from './wallet.schemas.js'

function safeAmount(value: bigint): number {
  const amount = Number(value)
  if (!Number.isSafeInteger(amount)) throw new AppError(500, 'WALLET_AMOUNT_OVERFLOW', 'Wallet amount is outside the supported amount range.')
  return amount
}

function presentWithdrawal(row: typeof withdrawals.$inferSelect) {
  return { ...row, amount: safeAmount(row.amount) }
}

export async function getWithdrawalHistory(ownerId: string, filters: WithdrawalQuery) {
  const wallet = await getOrCreateWallet(ownerId)
  const condition = filters.status
    ? and(eq(withdrawals.walletAccountId, wallet.id), eq(withdrawals.status, filters.status))
    : eq(withdrawals.walletAccountId, wallet.id)
  const [total] = await db.select({ value: count() }).from(withdrawals).where(condition)
  const rows = await db.select().from(withdrawals).where(condition)
    .orderBy(desc(withdrawals.requestedAt), desc(withdrawals.id)).limit(filters.limit).offset(filters.offset)
  return { items: rows.map(presentWithdrawal), pagination: { limit: filters.limit, offset: filters.offset, total: total?.value ?? 0 } }
}

export async function getWithdrawal(ownerId: string, withdrawalId: string) {
  const wallet = await getOrCreateWallet(ownerId)
  const [row] = await db.select().from(withdrawals)
    .where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.walletAccountId, wallet.id))).limit(1)
  if (!row) throw new AppError(404, 'WITHDRAWAL_NOT_FOUND', 'Withdrawal not found.')
  return presentWithdrawal(row)
}

export async function requestWithdrawal(ownerId: string, input: WithdrawalRequest, idempotencyKey: string) {
  const wallet = await getOrCreateWallet(ownerId)
  if (wallet.status !== 'active') throw new AppError(403, 'WALLET_NOT_ACTIVE', 'This wallet is not active for withdrawals.')
  if (input.amountPaise < 1) throw new AppError(400, 'INVALID_WITHDRAWAL_AMOUNT', 'Withdrawal amount must be a positive number of paise.')
  if (input.amountPaise < env.WALLET_MIN_WITHDRAWAL_PAISE) throw new AppError(400, 'WITHDRAWAL_BELOW_MINIMUM', 'Withdrawal is below the configured minimum amount.')
  if (input.amountPaise > env.WALLET_MAX_WITHDRAWAL_PAISE) throw new AppError(400, 'WITHDRAWAL_ABOVE_MAXIMUM', 'Withdrawal is above the configured maximum amount.')

  await preparePayoutAccount(ownerId, input.payoutAccountId)
  const provider = getPayoutProvider()
  const [account] = await db.select().from(payoutAccounts).where(and(
    eq(payoutAccounts.id, input.payoutAccountId), eq(payoutAccounts.ownerId, ownerId),
    eq(payoutAccounts.verificationStatus, 'verified'), eq(payoutAccounts.provider, 'razorpayx'),
  )).limit(1)
  if (!account?.providerFundAccountId) throw new AppError(400, 'PAYOUT_ACCOUNT_NOT_VERIFIED', 'Choose a verified payout account belonging to your account.')

  const reserved = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(withdrawals).where(and(
      eq(withdrawals.walletAccountId, wallet.id), eq(withdrawals.idempotencyKey, idempotencyKey),
    )).limit(1)
    if (existing) {
      if (existing.amount !== BigInt(input.amountPaise) || existing.payoutAccountId !== input.payoutAccountId) {
        throw new AppError(409, 'IDEMPOTENCY_KEY_REUSED', 'This idempotency key was already used for a different withdrawal request.')
      }
      return { withdrawal: existing, isNew: false }
    }

    await tx.execute(sql`SELECT id FROM wallet_accounts WHERE id = ${wallet.id} FOR UPDATE`)
    const [balance] = await tx.select({ amount: sql<string>`COALESCE(SUM(${walletLedgerEntries.amount}), 0)::text` })
      .from(walletLedgerEntries).where(and(eq(walletLedgerEntries.walletAccountId, wallet.id), eq(walletLedgerEntries.bucket, 'available')))
    const amount = BigInt(input.amountPaise)
    if (BigInt(balance?.amount ?? '0') < amount) throw new AppError(409, 'INSUFFICIENT_AVAILABLE_BALANCE', 'Available wallet balance is too low for this withdrawal.')

    const [withdrawal] = await tx.insert(withdrawals).values({
      walletAccountId: wallet.id, payoutAccountId: account.id, amount, currency: wallet.currency,
      status: 'requested', provider: 'razorpayx', idempotencyKey, metadata: { payoutSubmission: 'submitting' },
    }).returning()
    if (!withdrawal) throw new AppError(500, 'WITHDRAWAL_CREATE_FAILED', 'Withdrawal could not be created.')
    const [transaction] = await tx.insert(walletTransactions).values({
      walletAccountId: wallet.id, transactionType: 'withdrawal_request', referenceType: 'withdrawal', referenceId: withdrawal.id,
      idempotencyKey: `withdrawal-request:${withdrawal.id}`, description: 'Withdrawal requested', metadata: { withdrawalId: withdrawal.id },
    }).returning({ id: walletTransactions.id })
    if (!transaction) throw new AppError(500, 'WALLET_TRANSACTION_FAILED', 'Withdrawal reservation could not be recorded.')
    await tx.insert(walletLedgerEntries).values([
      { transactionId: transaction.id, walletAccountId: wallet.id, bucket: 'available', amount: -amount },
      { transactionId: transaction.id, walletAccountId: wallet.id, bucket: 'processing', amount },
    ])
    return { withdrawal, isNew: true }
  })

  if (!reserved.isNew) return presentWithdrawal(reserved.withdrawal)

  try {
    const payout = await provider.createPayout({
      fundAccountId: account.providerFundAccountId,
      amountPaise: input.amountPaise,
      currency: wallet.currency,
      mode: account.accountType === 'upi' ? 'UPI' : 'IMPS',
      idempotencyKey: reserved.withdrawal.id,
      referenceId: reserved.withdrawal.id,
    })
    await db.update(withdrawals).set({
      providerPayoutId: payout.id,
      status: 'processing',
      processedAt: new Date(),
      failureReason: null,
      metadata: { payoutSubmission: 'accepted' },
    }).where(and(eq(withdrawals.id, reserved.withdrawal.id), eq(withdrawals.status, 'requested')))

    if (payout.status === 'processed') await finalizePayout({
      eventId: `provider-response:${reserved.withdrawal.id}`, eventType: 'payout.processed', payoutId: payout.id,
      referenceId: reserved.withdrawal.id, status: payout.status, failureReason: null,
    })
    else if (['rejected', 'reversed', 'failed', 'cancelled'].includes(payout.status)) await finalizePayout({
      eventId: `provider-response:${reserved.withdrawal.id}`, eventType: `payout.${payout.status}`, payoutId: payout.id,
      referenceId: reserved.withdrawal.id, status: payout.status, failureReason: payout.failureReason,
    })
  } catch (error) {
    if (error instanceof AppError && error.code === 'PAYOUT_PROVIDER_REJECTED') {
      await finalizePayout({
        eventId: `provider-rejection:${reserved.withdrawal.id}`, eventType: 'payout.rejected', payoutId: '',
        referenceId: reserved.withdrawal.id, status: 'rejected', failureReason: error.message,
      })
    } else {
      await db.update(withdrawals).set({ metadata: { payoutSubmission: 'unknown' } })
        .where(and(eq(withdrawals.id, reserved.withdrawal.id), eq(withdrawals.status, 'requested')))
      logger.warn({ withdrawalId: reserved.withdrawal.id, errorCode: error instanceof AppError ? error.code : 'UNKNOWN' }, 'Payout submission outcome is uncertain; withdrawal remains reserved for reconciliation')
    }
  }
  return getWithdrawal(ownerId, reserved.withdrawal.id)
}

async function finalizePayout(event: VerifiedPayoutEvent): Promise<'processed' | 'duplicate' | 'unmatched'> {
  return db.transaction(async (tx) => {
    if (!event.eventId) throw new AppError(400, 'INVALID_PAYOUT_EVENT', 'Payout event ID is required.')
    await tx.insert(webhookEvents).values({
      provider: 'razorpayx', providerEventId: event.eventId, eventType: event.eventType,
      payload: { payoutId: event.payoutId, referenceId: event.referenceId, status: event.status, failureReason: event.failureReason },
    }).onConflictDoNothing()
    const [storedEvent] = await tx.select().from(webhookEvents).where(and(
      eq(webhookEvents.provider, 'razorpayx'), eq(webhookEvents.providerEventId, event.eventId),
    )).for('update').limit(1)
    if (!storedEvent) throw new AppError(500, 'PAYOUT_EVENT_SAVE_FAILED', 'Payout event could not be recorded.')
    if (storedEvent.processingStatus !== 'received') return 'duplicate'

    const lookup = event.referenceId
      ? or(eq(withdrawals.providerPayoutId, event.payoutId), eq(withdrawals.id, event.referenceId))
      : eq(withdrawals.providerPayoutId, event.payoutId)
    const [withdrawal] = await tx.select().from(withdrawals).where(and(eq(withdrawals.provider, 'razorpayx'), lookup)).for('update').limit(1)
    if (!withdrawal) return 'unmatched'

    const isPaid = event.status === 'processed'
    const isFailed = ['rejected', 'reversed', 'failed', 'cancelled'].includes(event.status)
    const terminal = isPaid || isFailed
    const alreadyPaid = withdrawal.status === 'paid'
    const alreadyFailed = withdrawal.status === 'failed' || withdrawal.status === 'cancelled'
    const isReversalAfterPaid = isFailed && alreadyPaid && event.status === 'reversed'
    if (alreadyPaid && !isReversalAfterPaid || alreadyFailed) {
      await tx.update(webhookEvents).set({ processingStatus: 'ignored', processedAt: new Date() }).where(eq(webhookEvents.id, storedEvent.id))
      return 'processed'
    }
    if (!terminal) {
      await tx.update(withdrawals).set({ providerPayoutId: event.payoutId || withdrawal.providerPayoutId, status: 'processing', processedAt: new Date() }).where(eq(withdrawals.id, withdrawal.id))
      await tx.update(webhookEvents).set({ processingStatus: 'processed', processedAt: new Date() }).where(eq(webhookEvents.id, storedEvent.id))
      return 'processed'
    }

    const transactionType = isPaid ? 'withdrawal_success' : 'withdrawal_failure'
    const [transaction] = await tx.insert(walletTransactions).values({
      walletAccountId: withdrawal.walletAccountId, transactionType, referenceType: 'withdrawal', referenceId: withdrawal.id,
      idempotencyKey: `withdrawal-final:${withdrawal.id}:${isPaid ? 'paid' : 'failed'}`,
      description: isPaid ? 'Payout completed' : `Payout ${event.status}; amount returned to available balance`,
      metadata: { withdrawalId: withdrawal.id, payoutId: event.payoutId, eventId: event.eventId },
    }).onConflictDoNothing({ target: walletTransactions.idempotencyKey }).returning({ id: walletTransactions.id })

    if (transaction) {
      if (isPaid) {
        await tx.insert(walletLedgerEntries).values([
          { transactionId: transaction.id, walletAccountId: withdrawal.walletAccountId, bucket: 'processing', amount: -withdrawal.amount },
          { transactionId: transaction.id, walletAccountId: withdrawal.walletAccountId, bucket: 'withdrawn', amount: withdrawal.amount },
        ])
      } else {
        const fromBucket = isReversalAfterPaid ? 'withdrawn' : 'processing'
        await tx.insert(walletLedgerEntries).values([
          { transactionId: transaction.id, walletAccountId: withdrawal.walletAccountId, bucket: fromBucket, amount: -withdrawal.amount },
          { transactionId: transaction.id, walletAccountId: withdrawal.walletAccountId, bucket: 'available', amount: withdrawal.amount },
        ])
      }
    }

    await tx.update(withdrawals).set({
      providerPayoutId: event.payoutId || withdrawal.providerPayoutId,
      status: isPaid ? 'paid' : 'failed',
      failureReason: isPaid ? null : event.failureReason ?? `Payout ${event.status}`,
      processedAt: withdrawal.processedAt ?? new Date(), completedAt: new Date(),
    }).where(eq(withdrawals.id, withdrawal.id))
    await tx.update(webhookEvents).set({ processingStatus: 'processed', processedAt: new Date() }).where(eq(webhookEvents.id, storedEvent.id))
    return 'processed'
  })
}

export async function handlePayoutWebhook(event: VerifiedPayoutEvent) {
  const result = await finalizePayout(event)
  if (result === 'unmatched') logger.warn({ providerEventId: event.eventId, payoutId: event.payoutId }, 'Received payout webhook without a matching withdrawal; event retained for retry')
  return result
}

async function retryUnmatchedPayoutEvents() {
  const pending = await db.select().from(webhookEvents).where(and(
    eq(webhookEvents.provider, 'razorpayx'), eq(webhookEvents.processingStatus, 'received'),
  )).orderBy(webhookEvents.receivedAt).limit(50)
  const statuses = ['queued', 'pending', 'processing', 'processed', 'rejected', 'reversed', 'failed', 'cancelled'] as const
  for (const row of pending) {
    const payload = row.payload
    const payoutId = typeof payload.payoutId === 'string' ? payload.payoutId : ''
    const referenceId = typeof payload.referenceId === 'string' ? payload.referenceId : null
    const status = typeof payload.status === 'string' && (statuses as readonly string[]).includes(payload.status) ? payload.status as VerifiedPayoutEvent['status'] : null
    if (!payoutId || !status) {
      await db.update(webhookEvents).set({ processingStatus: 'ignored', processedAt: new Date(), errorMessage: 'Stored payout event payload is incomplete.' }).where(eq(webhookEvents.id, row.id))
      continue
    }
    await finalizePayout({ eventId: row.providerEventId, eventType: row.eventType, payoutId, referenceId, status, failureReason: typeof payload.failureReason === 'string' ? payload.failureReason : null })
  }
}

export async function runPayoutReconciliationJob() {
  try {
    await retryUnmatchedPayoutEvents()
    if (!env.WALLET_PAYOUTS_ENABLED || !env.WALLET_PAYOUT_FLOW_APPROVED || !env.RAZORPAYX_KEY_ID || !env.RAZORPAYX_KEY_SECRET || !env.RAZORPAYX_ACCOUNT_NUMBER) return
    const provider = getPayoutProvider()
    const olderThan = new Date(Date.now() - 30_000)
    const uncertain = await db.select().from(withdrawals).where(and(
      eq(withdrawals.provider, 'razorpayx'), eq(withdrawals.status, 'requested'), isNull(withdrawals.providerPayoutId),
      lte(withdrawals.requestedAt, olderThan),
      sql`${withdrawals.metadata}->>'payoutSubmission' IN ('submitting', 'unknown')`,
    )).orderBy(withdrawals.requestedAt).limit(20)

    for (const withdrawal of uncertain) {
      try {
        const matches = await provider.findPayoutsByReference(withdrawal.id)
        if (matches.length !== 1) {
          if (matches.length > 1) logger.error({ withdrawalId: withdrawal.id, matchCount: matches.length }, 'Multiple provider payouts share one withdrawal reference; manual reconciliation is required')
          else await db.update(withdrawals).set({ metadata: { payoutSubmission: 'unknown' } }).where(and(eq(withdrawals.id, withdrawal.id), eq(withdrawals.status, 'requested')))
          continue
        }
        const match = matches[0]!
        await db.update(withdrawals).set({ providerPayoutId: match.id, status: 'processing', processedAt: new Date(), metadata: { payoutSubmission: 'reconciled' } })
          .where(and(eq(withdrawals.id, withdrawal.id), eq(withdrawals.status, 'requested')))
      } catch (error) {
        logger.warn({ withdrawalId: withdrawal.id, errorCode: error instanceof AppError ? error.code : 'UNKNOWN' }, 'Could not reconcile uncertain payout submission')
      }
    }

    const staleProcessing = new Date(Date.now() - 10 * 60_000)
    const inProgress = await db.select().from(withdrawals).where(and(
      eq(withdrawals.provider, 'razorpayx'), eq(withdrawals.status, 'processing'), sql`${withdrawals.providerPayoutId} IS NOT NULL`,
      lte(withdrawals.processedAt, staleProcessing),
    )).orderBy(withdrawals.processedAt).limit(20)
    for (const withdrawal of inProgress) {
      if (!withdrawal.providerPayoutId) continue
      try {
        const payout = await provider.getPayoutStatus(withdrawal.providerPayoutId)
        if (payout.status === 'processing' || payout.status === 'pending' || payout.status === 'queued') continue
        await finalizePayout({
          eventId: `reconcile:${withdrawal.id}:${payout.status}`, eventType: `payout.${payout.status}`,
          payoutId: payout.id, referenceId: withdrawal.id, status: payout.status, failureReason: payout.failureReason,
        })
      } catch (error) {
        logger.warn({ withdrawalId: withdrawal.id, providerPayoutId: withdrawal.providerPayoutId, errorCode: error instanceof AppError ? error.code : 'UNKNOWN' }, 'Could not refresh payout status during reconciliation')
      }
    }
  } catch (error) {
    logger.error({ err: error }, 'Wallet payout reconciliation job failed')
  }
}
