import { and, count, desc, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { earningRecords, payoutAccounts, walletLedgerEntries, walletTransactions } from '../../db/schema.js'
import { env } from '../../config/env.js'
import { AppError } from '../../shared/errors.js'
import { getOrCreateWallet } from './wallet-access.service.js'
import type { EarningQuery, TransactionQuery } from './wallet.schemas.js'

function safeAmount(value: bigint): number {
  const amount = Number(value)
  if (!Number.isSafeInteger(amount)) throw new AppError(500, 'WALLET_AMOUNT_OVERFLOW', 'Wallet balance is outside the supported amount range.')
  return amount
}

export async function getWalletSummary(ownerId: string) {
  const wallet = await getOrCreateWallet(ownerId)
  const [verifiedPayoutAccount] = await db.select({ id: payoutAccounts.id }).from(payoutAccounts)
    .where(and(eq(payoutAccounts.ownerId, ownerId), eq(payoutAccounts.verificationStatus, 'verified'))).limit(1)
  const [payoutAccountToPrepare] = await db.select({ id: payoutAccounts.id }).from(payoutAccounts)
    .where(and(eq(payoutAccounts.ownerId, ownerId), eq(payoutAccounts.verificationStatus, 'pending'), isNull(payoutAccounts.providerFundAccountId))).limit(1)
  const balances = await db.select({ bucket: walletLedgerEntries.bucket, amount: sql<string>`COALESCE(SUM(${walletLedgerEntries.amount}), 0)::text` })
    .from(walletLedgerEntries).where(eq(walletLedgerEntries.walletAccountId, wallet.id)).groupBy(walletLedgerEntries.bucket)
  const totals = new Map(balances.map((row) => [row.bucket, BigInt(row.amount)]))
  const pending = totals.get('pending') ?? 0n
  const available = totals.get('available') ?? 0n
  const processing = totals.get('processing') ?? 0n
  const withdrawn = totals.get('withdrawn') ?? 0n
  const payoutConfigured = env.WALLET_PAYOUTS_ENABLED && env.WALLET_PAYOUT_FLOW_APPROVED && Boolean(env.RAZORPAYX_KEY_ID && env.RAZORPAYX_KEY_SECRET && env.RAZORPAYX_ACCOUNT_NUMBER)
  return {
    walletAccountId: wallet.id,
    currency: wallet.currency,
    status: wallet.status,
    pendingAmount: safeAmount(pending),
    availableAmount: safeAmount(available),
    processingAmount: safeAmount(processing),
    withdrawnAmount: safeAmount(withdrawn),
    totalNetEarnings: safeAmount(pending + available + processing + withdrawn),
    canWithdraw: wallet.status === 'active' && available >= BigInt(env.WALLET_MIN_WITHDRAWAL_PAISE) && payoutConfigured && Boolean(verifiedPayoutAccount || payoutAccountToPrepare),
    minimumWithdrawalAmount: env.WALLET_MIN_WITHDRAWAL_PAISE,
    maximumWithdrawalAmount: env.WALLET_MAX_WITHDRAWAL_PAISE,
    hasVerifiedPayoutAccount: Boolean(verifiedPayoutAccount),
    hasSavedPayoutAccount: Boolean(verifiedPayoutAccount || payoutAccountToPrepare),
  }
}

export async function getWalletTransactions(ownerId: string, filters: TransactionQuery) {
  const wallet = await getOrCreateWallet(ownerId)
  const conditions = filters.type ? and(eq(walletTransactions.walletAccountId, wallet.id), eq(walletTransactions.transactionType, filters.type)) : eq(walletTransactions.walletAccountId, wallet.id)
  const [totalRow] = await db.select({ total: count() }).from(walletTransactions).where(conditions)
  const rows = await db.select().from(walletTransactions).where(conditions).orderBy(desc(walletTransactions.createdAt), desc(walletTransactions.id)).limit(filters.limit).offset(filters.offset)
  const entries = rows.length ? await db.select().from(walletLedgerEntries).where(sql`${walletLedgerEntries.transactionId} IN (${sql.join(rows.map((row) => sql`${row.id}`), sql`, `)})`).orderBy(walletLedgerEntries.createdAt) : []
  const entriesByTransaction = new Map<string, typeof entries>()
  for (const entry of entries) entriesByTransaction.set(entry.transactionId, [...(entriesByTransaction.get(entry.transactionId) ?? []), entry])
  return { items: rows.map((row) => ({ ...row, entries: (entriesByTransaction.get(row.id) ?? []).map((entry) => ({ ...entry, amount: safeAmount(entry.amount) })) })), pagination: { limit: filters.limit, offset: filters.offset, total: totalRow?.total ?? 0 } }
}

export async function getWalletTransaction(ownerId: string, transactionId: string) {
  const wallet = await getOrCreateWallet(ownerId)
  const [transaction] = await db.select().from(walletTransactions).where(and(eq(walletTransactions.id, transactionId), eq(walletTransactions.walletAccountId, wallet.id))).limit(1)
  if (!transaction) throw new AppError(404, 'WALLET_TRANSACTION_NOT_FOUND', 'Wallet transaction not found.')
  const entries = await db.select().from(walletLedgerEntries).where(eq(walletLedgerEntries.transactionId, transaction.id)).orderBy(walletLedgerEntries.createdAt)
  return { ...transaction, entries: entries.map((entry) => ({ ...entry, amount: safeAmount(entry.amount) })) }
}

export async function getWalletEarnings(ownerId: string, filters: EarningQuery) {
  const wallet = await getOrCreateWallet(ownerId)
  const totalResult = await db.execute<{ total: string }>(sql`SELECT count(*)::text AS total FROM earning_records WHERE wallet_account_id = ${wallet.id} ${filters.status ? sql`AND status = ${filters.status}` : sql``}`)
  const total = totalResult.rows[0]?.total ?? '0'
  const rows = await db.execute<Record<string, unknown>>(sql`SELECT id, profile_id AS "profileId", source_type AS "sourceType", source_id AS "sourceId", payment_provider AS "paymentProvider", payment_id AS "paymentId", gross_amount::text AS "grossAmount", commission_amount::text AS "commissionAmount", gateway_fee_amount::text AS "gatewayFeeAmount", tax_amount::text AS "taxAmount", net_amount::text AS "netAmount", currency, status, expected_release_at AS "expectedReleaseAt", funds_available_at AS "fundsAvailableAt", released_at AS "releasedAt", metadata, created_at AS "createdAt" FROM earning_records WHERE wallet_account_id = ${wallet.id} ${filters.status ? sql`AND status = ${filters.status}` : sql``} ORDER BY created_at DESC, id DESC LIMIT ${filters.limit} OFFSET ${filters.offset}`)
  const items = rows.rows.map((row) => ({ ...row, grossAmount: safeAmount(BigInt(String(row.grossAmount))), commissionAmount: safeAmount(BigInt(String(row.commissionAmount))), gatewayFeeAmount: safeAmount(BigInt(String(row.gatewayFeeAmount))), taxAmount: safeAmount(BigInt(String(row.taxAmount))), netAmount: safeAmount(BigInt(String(row.netAmount))) }))
  return { items, pagination: { limit: filters.limit, offset: filters.offset, total: Number(total) } }
}

export async function getWalletEarning(ownerId: string, earningId: string) {
  const wallet = await getOrCreateWallet(ownerId)
  const [earning] = await db.select().from(earningRecords).where(and(
    eq(earningRecords.id, earningId), eq(earningRecords.walletAccountId, wallet.id),
  )).limit(1)
  if (!earning) throw new AppError(404, 'EARNING_NOT_FOUND', 'Earning not found.')
  return {
    id: earning.id, profileId: earning.profileId, sourceType: earning.sourceType, sourceId: earning.sourceId,
    paymentProvider: earning.paymentProvider, paymentId: earning.paymentId,
    grossAmount: safeAmount(earning.grossAmount), commissionAmount: safeAmount(earning.commissionAmount),
    gatewayFeeAmount: safeAmount(earning.gatewayFeeAmount), taxAmount: safeAmount(earning.taxAmount),
    netAmount: safeAmount(earning.netAmount), currency: earning.currency, status: earning.status,
    expectedReleaseAt: earning.expectedReleaseAt, fundsAvailableAt: earning.fundsAvailableAt,
    releasedAt: earning.releasedAt, createdAt: earning.createdAt,
  }
}
