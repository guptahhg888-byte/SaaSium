import { and, eq, isNull } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { actions, businessTypeActions, businessTypes, profiles, walletAccounts } from '../../db/schema.js'
import { AppError } from '../../shared/errors.js'

export async function assertWalletAccess(ownerId: string, profileId?: string): Promise<void> {
  const [eligible] = await db.select({ profileId: profiles.id })
    .from(profiles)
    .innerJoin(businessTypeActions, eq(businessTypeActions.businessTypeId, profiles.businessTypeId))
    .innerJoin(actions, eq(actions.id, businessTypeActions.actionId))
    .innerJoin(businessTypes, eq(businessTypes.id, profiles.businessTypeId))
    .where(and(eq(profiles.userId, ownerId), ...(profileId ? [eq(profiles.id, profileId)] : []), isNull(profiles.deletedAt), eq(businessTypes.isActive, true), eq(businessTypes.walletAccess, true), eq(actions.key, 'book_appointment'), eq(actions.isActive, true), eq(businessTypeActions.isEnabled, true)))
    .limit(1)
  if (!eligible) throw new AppError(403, 'WALLET_NOT_AVAILABLE', 'Wallet features are available to profiles with booking appointment access.')
}

export async function getOrCreateWallet(ownerId: string, currency = 'INR') {
  await assertWalletAccess(ownerId)
  const [created] = await db.insert(walletAccounts).values({ ownerId, currency }).onConflictDoNothing({ target: [walletAccounts.ownerId, walletAccounts.currency] }).returning()
  if (created) return created
  const [existing] = await db.select().from(walletAccounts).where(and(eq(walletAccounts.ownerId, ownerId), eq(walletAccounts.currency, currency))).limit(1)
  if (!existing) throw new AppError(500, 'WALLET_CREATE_FAILED', 'Wallet could not be loaded.')
  return existing
}

export async function getExistingWallet(ownerId: string) {
  await assertWalletAccess(ownerId)
  const [wallet] = await db.select().from(walletAccounts).where(eq(walletAccounts.ownerId, ownerId)).limit(1)
  if (!wallet) throw new AppError(404, 'WALLET_NOT_FOUND', 'Wallet not found.')
  return wallet
}
