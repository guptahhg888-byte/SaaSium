import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, requireAuth, requireSameOrigin } from '../../middleware/auth.js'
import type { AuthenticatedRequest } from '../../shared/types.js'
import { AppError } from '../../shared/errors.js'
import { asyncHandler } from '../../shared/async-handler.js'
import { addPayoutAccount, listPayoutAccounts, setPrimaryPayoutAccount } from './payout/payout-account.service.js'
import { RazorpayXPayoutProvider } from './payout/providers/razorpayx.provider.js'
import { getWalletEarning, getWalletEarnings, getWalletSummary, getWalletTransaction, getWalletTransactions } from './wallet.service.js'
import { earningQuerySchema, payoutAccountInputSchema, payoutAccountPatchSchema, transactionQuerySchema, withdrawalQuerySchema, withdrawalRequestSchema } from './wallet.schemas.js'
import { getWithdrawal, getWithdrawalHistory, handlePayoutWebhook, requestWithdrawal } from './withdrawals.service.js'

function ownerId(request: AuthenticatedRequest): string {
  if (!request.userId) throw new AppError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
  return request.userId
}

function parseQuery<T>(schema: { safeParse(input: unknown): { success: true; data: T } | { success: false; error: { flatten(): unknown } } }, input: unknown): T {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new AppError(400, 'INVALID_QUERY', 'Query parameters are invalid.', parsed.error.flatten())
  return parsed.data
}

export const walletRouter = Router()
walletRouter.use(requireAuth)

walletRouter.get('/admin/:targetOwnerId', requireAdmin, asyncHandler(async (request, response) => {
  const targetOwnerId = z.uuid().safeParse(request.params.targetOwnerId)
  if (!targetOwnerId.success) throw new AppError(400, 'INVALID_OWNER_ID', 'Owner ID must be a UUID.')
  response.json({ data: await getWalletSummary(targetOwnerId.data) })
}))

walletRouter.get('/admin/:targetOwnerId/payout-account', requireAdmin, asyncHandler(async (request, response) => {
  const targetOwnerId = z.uuid().safeParse(request.params.targetOwnerId)
  const query = z.object({ profileId: z.uuid() }).safeParse(request.query)
  if (!targetOwnerId.success || !query.success) throw new AppError(400, 'INVALID_OWNER_ID', 'Owner and profile IDs must be valid UUIDs.')
  response.json({ data: await listPayoutAccounts(targetOwnerId.data, query.data.profileId) })
}))

walletRouter.get('/admin/:targetOwnerId/withdrawals', requireAdmin, asyncHandler(async (request, response) => {
  const targetOwnerId = z.uuid().safeParse(request.params.targetOwnerId)
  if (!targetOwnerId.success) throw new AppError(400, 'INVALID_OWNER_ID', 'Owner ID must be a UUID.')
  const filters = parseQuery(withdrawalQuerySchema, request.query)
  response.json({ data: await getWithdrawalHistory(targetOwnerId.data, filters) })
}))

walletRouter.post('/admin/:targetOwnerId/withdrawals', requireAdmin, requireSameOrigin, asyncHandler(async (request, response) => {
  const targetOwnerId = z.uuid().safeParse(request.params.targetOwnerId)
  const parsed = withdrawalRequestSchema.safeParse(request.body)
  if (!targetOwnerId.success || !parsed.success) throw new AppError(400, 'INVALID_WITHDRAWAL_REQUEST', 'Withdrawal request is invalid.')
  const key = request.get('idempotency-key')?.trim()
  if (!key || key.length < 8 || key.length > 160) throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Provide an Idempotency-Key header between 8 and 160 characters.')
  response.status(202).json({ data: await requestWithdrawal(targetOwnerId.data, parsed.data, key) })
}))

walletRouter.get('/', asyncHandler(async (request, response) => {
  response.json({ data: await getWalletSummary(ownerId(request as AuthenticatedRequest)) })
}))

walletRouter.get('/transactions', asyncHandler(async (request, response) => {
  const filters = parseQuery(transactionQuerySchema, request.query)
  response.json({ data: await getWalletTransactions(ownerId(request as AuthenticatedRequest), filters) })
}))

walletRouter.get('/transactions/:transactionId', asyncHandler(async (request, response) => {
  const { transactionId } = request.params
  const parsedId = transactionIdSchema.safeParse(transactionId)
  if (!parsedId.success) throw new AppError(400, 'INVALID_TRANSACTION_ID', 'Transaction ID must be a UUID.')
  response.json({ data: await getWalletTransaction(ownerId(request as AuthenticatedRequest), parsedId.data) })
}))

walletRouter.get('/earnings', asyncHandler(async (request, response) => {
  const filters = parseQuery(earningQuerySchema, request.query)
  response.json({ data: await getWalletEarnings(ownerId(request as AuthenticatedRequest), filters) })
}))

walletRouter.get('/earnings/:earningId', asyncHandler(async (request, response) => {
  const parsedId = transactionIdSchema.safeParse(request.params.earningId)
  if (!parsedId.success) throw new AppError(400, 'INVALID_EARNING_ID', 'Earning ID must be a UUID.')
  response.json({ data: await getWalletEarning(ownerId(request as AuthenticatedRequest), parsedId.data) })
}))

walletRouter.get('/withdrawals', asyncHandler(async (request, response) => {
  const filters = parseQuery(withdrawalQuerySchema, request.query)
  response.json({ data: await getWithdrawalHistory(ownerId(request as AuthenticatedRequest), filters) })
}))

walletRouter.post('/withdrawals', requireSameOrigin, asyncHandler(async (request, response) => {
  const parsed = withdrawalRequestSchema.safeParse(request.body)
  if (!parsed.success) throw new AppError(400, 'INVALID_WITHDRAWAL_REQUEST', 'Withdrawal request is invalid.', parsed.error.flatten())
  const key = request.get('idempotency-key')?.trim()
  if (!key || key.length < 8 || key.length > 160) throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Provide an Idempotency-Key header between 8 and 160 characters.')
  response.status(202).json({ data: await requestWithdrawal(ownerId(request as AuthenticatedRequest), parsed.data, key) })
}))

walletRouter.get('/withdrawals/:withdrawalId', asyncHandler(async (request, response) => {
  const parsedId = transactionIdSchema.safeParse(request.params.withdrawalId)
  if (!parsedId.success) throw new AppError(400, 'INVALID_WITHDRAWAL_ID', 'Withdrawal ID must be a UUID.')
  response.json({ data: await getWithdrawal(ownerId(request as AuthenticatedRequest), parsedId.data) })
}))

walletRouter.get('/payout-account', asyncHandler(async (request, response) => {
  const query = z.object({ profileId: z.uuid().optional() }).safeParse(request.query)
  if (!query.success) throw new AppError(400, 'INVALID_PROFILE_ID', 'Profile ID must be a UUID.')
  response.json({ data: await listPayoutAccounts(ownerId(request as AuthenticatedRequest), query.data.profileId) })
}))

walletRouter.post('/payout-account', requireSameOrigin, asyncHandler(async (request, response) => {
  const parsed = payoutAccountInputSchema.safeParse(request.body)
  if (!parsed.success) throw new AppError(400, 'INVALID_PAYOUT_ACCOUNT', 'Payout account details are invalid.', parsed.error.flatten())
  response.status(201).json({ data: await addPayoutAccount(ownerId(request as AuthenticatedRequest), parsed.data) })
}))

walletRouter.patch('/payout-account/:accountId', requireSameOrigin, asyncHandler(async (request, response) => {
  const parsedId = transactionIdSchema.safeParse(request.params.accountId)
  if (!parsedId.success) throw new AppError(400, 'INVALID_PAYOUT_ACCOUNT_ID', 'Payout account ID must be a UUID.')
  const parsed = payoutAccountPatchSchema.safeParse(request.body)
  if (!parsed.success) throw new AppError(400, 'INVALID_PAYOUT_ACCOUNT', 'Payout account update is invalid.', parsed.error.flatten())
  response.json({ data: await setPrimaryPayoutAccount(ownerId(request as AuthenticatedRequest), parsedId.data, parsed.data.isPrimary) })
}))

const transactionIdSchema = z.string().uuid()

export const walletWebhookRouter = Router()
walletWebhookRouter.post('/razorpayx/payouts', asyncHandler(async (request, response) => {
  const rawBody = (request as typeof request & { rawBody?: Buffer }).rawBody
  const signature = request.get('x-razorpay-signature')
  const eventId = request.get('x-razorpay-event-id')
  if (!rawBody || !signature || !eventId) throw new AppError(400, 'INVALID_PAYOUT_WEBHOOK', 'Payout webhook signature, event ID and raw body are required.')
  const event = new RazorpayXPayoutProvider().verifyWebhook(rawBody, signature, eventId)
  const result = await handlePayoutWebhook(event)
  response.status(200).json({ data: { received: true, duplicate: result === 'duplicate', matched: result !== 'unmatched' } })
}))
