import { and, eq, lte, sql } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { earningRecords, walletLedgerEntries, walletTransactions } from '../../db/schema.js'
import { logger } from '../../shared/logger.js'
import { isEarningReleaseEligible } from './wallet-calculations.js'

export async function releaseEligibleEarnings(batchSize = 100): Promise<number> {
  let releasedCount = 0
  await db.transaction(async (tx) => {
    const eligible = await tx.select().from(earningRecords)
      .where(and(eq(earningRecords.status, 'pending'), lte(earningRecords.expectedReleaseAt, new Date()), lte(earningRecords.fundsAvailableAt, new Date())))
      .orderBy(earningRecords.expectedReleaseAt).limit(batchSize).for('update', { skipLocked: true })
    for (const earning of eligible) {
      if (!isEarningReleaseEligible(earning, new Date())) continue
      const [transaction] = await tx.insert(walletTransactions).values({
        walletAccountId: earning.walletAccountId, transactionType: 'earning_release', referenceType: 'payment', referenceId: earning.paymentId,
        idempotencyKey: `earning-release:${earning.id}`.slice(0, 160), description: 'Earning released to available balance', metadata: { earningId: earning.id },
      }).onConflictDoNothing({ target: walletTransactions.idempotencyKey }).returning({ id: walletTransactions.id })
      if (!transaction) continue
      await tx.insert(walletLedgerEntries).values([
        { transactionId: transaction.id, walletAccountId: earning.walletAccountId, bucket: 'pending', amount: -earning.netAmount },
        { transactionId: transaction.id, walletAccountId: earning.walletAccountId, bucket: 'available', amount: earning.netAmount },
      ])
      const [updated] = await tx.update(earningRecords).set({ status: 'released', releasedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(earningRecords.id, earning.id), eq(earningRecords.status, 'pending'))).returning({ id: earningRecords.id })
      if (updated) releasedCount += 1
    }
  })
  if (releasedCount) logger.info({ releasedCount }, 'Wallet earnings released to available balance')
  return releasedCount
}

export async function runEarningsReleaseJob() {
  try { await releaseEligibleEarnings() }
  catch (error) { logger.error({ err: error }, 'Wallet earnings release job failed') }
}
