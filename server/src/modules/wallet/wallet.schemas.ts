import { z } from 'zod'

const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
})

export const transactionQuerySchema = pageSchema.extend({
  type: z.enum(['earning_pending', 'earning_release', 'withdrawal_request', 'withdrawal_success', 'withdrawal_failure', 'refund', 'reversal', 'adjustment']).optional(),
})

export const earningQuerySchema = pageSchema.extend({
  status: z.enum(['pending', 'released', 'on_hold', 'reversed']).optional(),
})

export const withdrawalQuerySchema = pageSchema.extend({
  status: z.enum(['requested', 'processing', 'paid', 'failed', 'cancelled']).optional(),
})

export const withdrawalRequestSchema = z.object({
  amountPaise: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  payoutAccountId: z.uuid(),
}).strict()

export const payoutAccountInputSchema = z.discriminatedUnion('accountType', [
  z.object({ profileId: z.uuid(), accountType: z.literal('bank'), accountHolderName: z.string().trim().min(2).max(160), accountNumber: z.string().regex(/^\d{8,18}$/), ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/) }).strict(),
  z.object({ profileId: z.uuid(), accountType: z.literal('upi'), accountHolderName: z.string().trim().min(2).max(160), upiId: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{2,256}@[a-zA-Z]{2,64}$/) }).strict(),
])

export const payoutAccountPatchSchema = z.object({ isPrimary: z.boolean() }).strict()

export type TransactionQuery = z.infer<typeof transactionQuerySchema>
export type EarningQuery = z.infer<typeof earningQuerySchema>
export type WithdrawalQuery = z.infer<typeof withdrawalQuerySchema>
export type WithdrawalRequest = z.infer<typeof withdrawalRequestSchema>
export type PayoutAccountInput = z.infer<typeof payoutAccountInputSchema>
