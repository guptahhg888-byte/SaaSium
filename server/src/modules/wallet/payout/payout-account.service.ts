import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { db } from '../../../db/client.js'
import { actions, businessTypeActions, payoutAccounts, profileContacts, profiles, users } from '../../../db/schema.js'
import { env } from '../../../config/env.js'
import { AppError } from '../../../shared/errors.js'
import { assertWalletAccess } from '../wallet-access.service.js'
import type { PayoutAccountInput } from '../wallet.schemas.js'
import { getPayoutProvider } from './payout.service.js'

function encryptionKey() {
  if (env.WALLET_ENCRYPTION_KEY) return Buffer.from(env.WALLET_ENCRYPTION_KEY, 'hex')
  if (env.NODE_ENV === 'development') return createHmac('sha256', env.SESSION_SECRET).update('saasium:payout-account-encryption:v1').digest()
  throw new AppError(503, 'PAYOUT_ENCRYPTION_NOT_CONFIGURED', 'Payout account encryption is not configured.')
}

export function encryptPayoutDetails(value: Record<string, string>): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return [iv.toString('hex'), cipher.getAuthTag().toString('hex'), encrypted.toString('hex')].join(':')
}

export function decryptPayoutDetails(value: string): Record<string, string> {
  const [ivHex, tagHex, encryptedHex] = value.split(':')
  if (!ivHex || !tagHex || !encryptedHex) throw new AppError(500, 'PAYOUT_DETAILS_CORRUPTED', 'Stored payout account details could not be read.')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivHex, 'hex'))
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()]).toString('utf8')) as Record<string, string>
}

export async function listPayoutAccounts(ownerId: string, profileId?: string) {
  await assertWalletAccess(ownerId, profileId)
  return db.select({ id: payoutAccounts.id, provider: payoutAccounts.provider, accountType: payoutAccounts.accountType, accountHolderName: payoutAccounts.accountHolderName, accountLast4: payoutAccounts.accountLast4, verificationStatus: payoutAccounts.verificationStatus, providerAccountReady: sql<boolean>`${payoutAccounts.providerFundAccountId} IS NOT NULL`, isPrimary: payoutAccounts.isPrimary, createdAt: payoutAccounts.createdAt, updatedAt: payoutAccounts.updatedAt })
    .from(payoutAccounts).where(and(eq(payoutAccounts.ownerId, ownerId), ...(profileId ? [eq(payoutAccounts.profileId, profileId)] : []))).orderBy(desc(payoutAccounts.isPrimary), payoutAccounts.createdAt)
}

export async function addPayoutAccount(ownerId: string, input: PayoutAccountInput) {
  await assertWalletAccess(ownerId, input.profileId)
  const encryptedDetails = encryptPayoutDetails(input.accountType === 'bank' ? { accountNumber: input.accountNumber, ifsc: input.ifsc } : { upiId: input.upiId })
  const [profile] = await db.select({ id: profiles.id })
    .from(profiles).innerJoin(businessTypeActions, eq(businessTypeActions.businessTypeId, profiles.businessTypeId)).innerJoin(actions, eq(actions.id, businessTypeActions.actionId))
    .where(and(eq(profiles.id, input.profileId), eq(profiles.userId, ownerId), isNull(profiles.deletedAt), eq(actions.key, 'book_appointment'), eq(actions.isActive, true), eq(businessTypeActions.isEnabled, true))).limit(1)
  if (!profile) throw new AppError(403, 'WALLET_NOT_AVAILABLE', 'Wallet features are not enabled for this profile.')
  const account = await db.transaction(async (tx) => {
    await tx.update(payoutAccounts).set({ isPrimary: false, updatedAt: new Date() }).where(and(eq(payoutAccounts.ownerId, ownerId), eq(payoutAccounts.profileId, input.profileId)))
    const [created] = await tx.insert(payoutAccounts).values({
      ownerId, profileId: input.profileId, provider: 'razorpayx', providerContactId: null, providerFundAccountId: null,
      accountType: input.accountType, accountHolderName: input.accountHolderName,
      accountLast4: input.accountType === 'bank' ? input.accountNumber.slice(-4) : null,
      encryptedDetails, verificationStatus: 'pending', isPrimary: true,
    }).returning({ id: payoutAccounts.id, accountType: payoutAccounts.accountType, accountHolderName: payoutAccounts.accountHolderName, accountLast4: payoutAccounts.accountLast4, verificationStatus: payoutAccounts.verificationStatus, providerAccountReady: sql<boolean>`${payoutAccounts.providerFundAccountId} IS NOT NULL`, isPrimary: payoutAccounts.isPrimary })
    return created
  })
  if (!account) throw new AppError(500, 'PAYOUT_ACCOUNT_CREATE_FAILED', 'Payout account could not be saved.')
  return account
}

export async function preparePayoutAccount(ownerId: string, accountId: string) {
  const [account] = await db.select().from(payoutAccounts).where(and(eq(payoutAccounts.id, accountId), eq(payoutAccounts.ownerId, ownerId))).limit(1)
  if (!account) throw new AppError(404, 'PAYOUT_ACCOUNT_NOT_FOUND', 'Payout account not found.')
  await assertWalletAccess(ownerId, account.profileId)
  if (account.verificationStatus === 'verified' && account.providerFundAccountId) return account
  if (account.providerFundAccountId) throw new AppError(409, 'PAYOUT_ACCOUNT_PENDING_VERIFICATION', 'The payout account is awaiting provider verification.')
  const provider = getPayoutProvider()
  const details = decryptPayoutDetails(account.encryptedDetails)
  const [owner] = await db.select({ fullName: users.fullName, email: users.email }).from(users).where(eq(users.id, ownerId)).limit(1)
  const [profile] = await db.select({ displayName: profiles.displayName, phoneValues: profileContacts.phoneValues })
    .from(profiles).innerJoin(businessTypeActions, eq(businessTypeActions.businessTypeId, profiles.businessTypeId)).innerJoin(actions, eq(actions.id, businessTypeActions.actionId))
    .leftJoin(profileContacts, eq(profileContacts.profileId, profiles.id))
    .where(and(eq(profiles.id, account.profileId), eq(profiles.userId, ownerId), eq(actions.key, 'book_appointment'), eq(actions.isActive, true), eq(businessTypeActions.isEnabled, true))).limit(1)
  const phone = profile?.phoneValues?.[0]
  if (!owner || !profile || !phone) throw new AppError(400, 'PAYOUT_CONTACT_PHONE_REQUIRED', 'Add a phone number to your booking-enabled profile before setting up withdrawals.')
  const contact = await provider.createContact({ name: account.accountHolderName || profile.displayName || owner.fullName, email: owner.email, phone, ownerReference: ownerId })
  const fundAccount = await provider.createFundAccount({ contactId: contact.id, accountType: account.accountType, accountHolderName: account.accountHolderName, ...(account.accountType === 'bank' ? { accountNumber: details.accountNumber!, ifsc: details.ifsc! } : { upiId: details.upiId! }) })
  const [updated] = await db.update(payoutAccounts).set({ providerContactId: contact.id, providerFundAccountId: fundAccount.id, verificationStatus: fundAccount.active ? 'verified' : 'pending', updatedAt: new Date() }).where(eq(payoutAccounts.id, account.id)).returning()
  if (!updated) throw new AppError(500, 'PAYOUT_ACCOUNT_UPDATE_FAILED', 'Payout account could not be prepared.')
  if (!fundAccount.active) throw new AppError(409, 'PAYOUT_ACCOUNT_PENDING_VERIFICATION', 'The payout provider has not verified this account yet.')
  return updated
}

export async function setPrimaryPayoutAccount(ownerId: string, accountId: string, isPrimary: boolean) {
  const [account] = await db.select({ id: payoutAccounts.id, profileId: payoutAccounts.profileId }).from(payoutAccounts).where(and(eq(payoutAccounts.id, accountId), eq(payoutAccounts.ownerId, ownerId))).limit(1)
  if (!account) throw new AppError(404, 'PAYOUT_ACCOUNT_NOT_FOUND', 'Payout account not found.')
  await assertWalletAccess(ownerId, account.profileId)
  await db.transaction(async (tx) => {
    if (isPrimary) await tx.update(payoutAccounts).set({ isPrimary: false, updatedAt: new Date() }).where(and(eq(payoutAccounts.ownerId, ownerId), eq(payoutAccounts.profileId, account.profileId)))
    await tx.update(payoutAccounts).set({ isPrimary, updatedAt: new Date() }).where(eq(payoutAccounts.id, accountId))
  })
  return { id: accountId, isPrimary }
}
