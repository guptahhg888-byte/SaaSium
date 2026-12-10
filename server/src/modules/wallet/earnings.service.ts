import { and, eq, sql } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { earningRecords, profiles, walletAccounts, walletLedgerEntries, walletTransactions } from '../../db/schema.js'
import { env } from '../../config/env.js'
import { AppError } from '../../shared/errors.js'
import { logger } from '../../shared/logger.js'
import { getOrCreateWallet } from './wallet-access.service.js'
import { calculateEarningAmounts, nextCalendarDayStart } from './wallet-calculations.js'

export interface VerifiedCapturedPayment {
  provider: string
  paymentId: string
  captured: true
  signatureVerified: true
  ownerId: string
  profileId: string
  sourceType: string
  sourceId: string
  grossAmountPaise: number
  gatewayFeePaise?: number
  taxPaise?: number
  currency: string
  capturedAt: Date
  fundsAvailableAt?: Date | null
  metadata?: Record<string, unknown>
}

export async function createPendingEarning(payment: VerifiedCapturedPayment) {
  if (!payment.captured || !payment.signatureVerified) throw new AppError(400, 'PAYMENT_NOT_VERIFIED', 'A captured and verified payment is required to create an earning.')
  if (!/^[A-Z]{3}$/.test(payment.currency)) throw new AppError(400, 'INVALID_CURRENCY', 'Payment currency must be a three-letter uppercase code.')
  if (payment.currency !== 'INR') throw new AppError(422, 'UNSUPPORTED_WALLET_CURRENCY', 'The current wallet payout flow supports INR only.')
  const amounts = calculateEarningAmounts(payment.grossAmountPaise, env.WALLET_COMMISSION_BPS, payment.gatewayFeePaise, payment.taxPaise)
  const wallet = await getOrCreateWallet(payment.ownerId, payment.currency)
  const [eligibleProfile] = await db.select({ id: profiles.id }).from(profiles).where(and(eq(profiles.id, payment.profileId), eq(profiles.userId, payment.ownerId), eq(profiles.status, 'published'))).limit(1)
  if (!eligibleProfile) throw new AppError(403, 'PROFILE_NOT_OWNED_OR_PUBLISHED', 'Earnings require a published profile owned by this wallet owner.')
  const releaseAt = nextCalendarDayStart(payment.capturedAt, env.WALLET_RELEASE_TIMEZONE)
  const [earning] = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(earningRecords).where(and(eq(earningRecords.paymentProvider, payment.provider), eq(earningRecords.paymentId, payment.paymentId))).limit(1)
    if (existing) {
      assertDuplicatePaymentMatches(existing, payment, amounts)
      return [existing]
    }
    await tx.execute(sql`SELECT id FROM wallet_accounts WHERE id = ${wallet.id} FOR UPDATE`)
    const [created] = await tx.insert(earningRecords).values({
      walletAccountId: wallet.id, profileId: payment.profileId, sourceType: payment.sourceType, sourceId: payment.sourceId,
      paymentProvider: payment.provider, paymentId: payment.paymentId, grossAmount: amounts.gross, commissionAmount: amounts.commission,
      gatewayFeeAmount: amounts.gatewayFee, taxAmount: amounts.tax, netAmount: amounts.net, currency: payment.currency, expectedReleaseAt: releaseAt,
      fundsAvailableAt: payment.fundsAvailableAt ?? null,
      metadata: { ...(payment.metadata ?? {}), commissionVersion: env.WALLET_COMMISSION_VERSION, commissionBps: env.WALLET_COMMISSION_BPS },
    }).onConflictDoNothing().returning()
    if (!created) {
      const [raced] = await tx.select().from(earningRecords).where(and(eq(earningRecords.paymentProvider, payment.provider), eq(earningRecords.paymentId, payment.paymentId))).limit(1)
      if (raced) {
        assertDuplicatePaymentMatches(raced, payment, amounts)
        return [raced]
      }
      throw new AppError(409, 'EARNING_REFERENCE_EXISTS', 'An earning already exists for this source reference.')
    }
    const [transaction] = await tx.insert(walletTransactions).values({
      walletAccountId: wallet.id, transactionType: 'earning_pending', referenceType: 'payment', referenceId: payment.paymentId,
      idempotencyKey: `earning:${payment.provider}:${payment.paymentId}`.slice(0, 160), description: 'Payment earning pending release',
      metadata: { earningId: created.id, sourceType: payment.sourceType, sourceId: payment.sourceId },
    }).returning({ id: walletTransactions.id })
    if (!transaction) throw new AppError(500, 'WALLET_TRANSACTION_FAILED', 'Pending earning could not be recorded.')
    await tx.insert(walletLedgerEntries).values({ transactionId: transaction.id, walletAccountId: wallet.id, bucket: 'pending', amount: amounts.net })
    return [created]
  })
  if (!earning) throw new AppError(500, 'EARNING_CREATE_FAILED', 'Pending earning could not be created.')
  return earning
}

function assertDuplicatePaymentMatches(existing: typeof earningRecords.$inferSelect, payment: VerifiedCapturedPayment, amounts: ReturnType<typeof calculateEarningAmounts>) {
  if (existing.profileId !== payment.profileId || existing.sourceType !== payment.sourceType || existing.sourceId !== payment.sourceId ||
    existing.grossAmount !== amounts.gross || existing.gatewayFeeAmount !== amounts.gatewayFee || existing.taxAmount !== amounts.tax || existing.currency !== payment.currency) {
    throw new AppError(409, 'EARNING_PAYMENT_REFERENCE_MISMATCH', 'This provider payment ID is already linked to a different earning.')
  }
}

export async function markPaymentFundsAvailable(provider: string, paymentId: string, availableAt: Date) {
  const [earning] = await db.update(earningRecords).set({ fundsAvailableAt: availableAt, updatedAt: new Date() })
    .where(and(eq(earningRecords.paymentProvider, provider), eq(earningRecords.paymentId, paymentId), eq(earningRecords.status, 'pending'))).returning({ id: earningRecords.id })
  return Boolean(earning)
}

export async function placeEarningOnHold(earningId: string, reason: string) {
  const [earning] = await db.update(earningRecords).set({ status: 'on_hold', holdReason: reason.slice(0, 240), updatedAt: new Date() })
    .where(and(eq(earningRecords.id, earningId), eq(earningRecords.status, 'pending'))).returning()
  if (!earning) throw new AppError(404, 'EARNING_NOT_PENDING', 'Only pending earnings can be put on hold.')
  return earning
}

export async function releaseEarningHold(earningId: string) {
  const [earning] = await db.update(earningRecords).set({ status: 'pending', holdReason: null, updatedAt: new Date() })
    .where(and(eq(earningRecords.id, earningId), eq(earningRecords.status, 'on_hold'))).returning()
  if (!earning) throw new AppError(404, 'EARNING_NOT_ON_HOLD', 'This earning is not on hold.')
  return earning
}

export async function reverseEarning(earningId: string, reason: string) {
  return db.transaction(async (tx) => {
    const [earning] = await tx.select().from(earningRecords).where(eq(earningRecords.id, earningId)).for('update').limit(1)
    if (!earning || earning.status === 'reversed') throw new AppError(404, 'EARNING_NOT_REVERSIBLE', 'This earning cannot be reversed.')
    await tx.execute(sql`SELECT id FROM wallet_accounts WHERE id = ${earning.walletAccountId} FOR UPDATE`)
    const bucket = earning.releasedAt ? 'available' : 'pending'
    const [balanceRow] = await tx.select({ amount: sql<string>`COALESCE(SUM(${walletLedgerEntries.amount}), 0)::text` }).from(walletLedgerEntries)
      .where(and(eq(walletLedgerEntries.walletAccountId, earning.walletAccountId), eq(walletLedgerEntries.bucket, bucket)))
    if (BigInt(balanceRow?.amount ?? '0') < earning.netAmount) {
      await tx.update(earningRecords).set({ status: 'on_hold', holdReason: `Refund needs manual recovery: ${reason}`.slice(0, 240), updatedAt: new Date() }).where(eq(earningRecords.id, earning.id))
      logger.warn({ earningId, walletAccountId: earning.walletAccountId }, 'Earning reversal requires manual recovery because the original bucket has insufficient funds')
      return { reversed: false, requiresRecovery: true }
    }
    const [transaction] = await tx.insert(walletTransactions).values({ walletAccountId: earning.walletAccountId, transactionType: 'reversal', referenceType: 'refund', referenceId: earning.id, idempotencyKey: `earning-reversal:${earning.id}`.slice(0, 160), description: reason.slice(0, 240), metadata: { earningId: earning.id } }).returning({ id: walletTransactions.id })
    if (!transaction) throw new AppError(500, 'WALLET_TRANSACTION_FAILED', 'Earning reversal could not be recorded.')
    await tx.insert(walletLedgerEntries).values({ transactionId: transaction.id, walletAccountId: earning.walletAccountId, bucket, amount: -earning.netAmount })
    await tx.update(earningRecords).set({ status: 'reversed', holdReason: null, updatedAt: new Date() }).where(eq(earningRecords.id, earning.id))
    return { reversed: true, requiresRecovery: false }
  })
}
