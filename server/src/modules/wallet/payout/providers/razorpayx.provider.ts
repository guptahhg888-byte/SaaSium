import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { env } from '../../../../config/env.js'
import { AppError } from '../../../../shared/errors.js'
import type { PayoutProvider, ProviderContactInput, ProviderFundAccountInput, ProviderPayout, ProviderPayoutInput, VerifiedPayoutEvent } from '../payout-provider.interface.js'

const providerResponseSchema = z.object({ id: z.string(), status: z.string().optional(), active: z.boolean().optional(), error: z.object({ description: z.string().optional(), reason: z.string().optional() }).optional() }).passthrough()
const providerCollectionSchema = z.object({ items: z.array(providerResponseSchema) }).passthrough()
const payoutStatuses = new Set<ProviderPayout['status']>(['queued', 'pending', 'processing', 'processed', 'rejected', 'reversed', 'failed', 'cancelled'])

export class RazorpayXPayoutProvider implements PayoutProvider {
  private credentials() {
    if (!env.RAZORPAYX_KEY_ID || !env.RAZORPAYX_KEY_SECRET || !env.RAZORPAYX_ACCOUNT_NUMBER) throw new AppError(503, 'PAYOUT_PROVIDER_NOT_CONFIGURED', 'RazorpayX payout credentials are not configured.')
    return { authorization: `Basic ${Buffer.from(`${env.RAZORPAYX_KEY_ID}:${env.RAZORPAYX_KEY_SECRET}`).toString('base64')}` }
  }

  private async request(path: string, init: RequestInit = {}) {
    const { authorization } = this.credentials()
    let response: Response
    try { response = await fetch(`https://api.razorpay.com/v1${path}`, { ...init, headers: { Authorization: authorization, 'Content-Type': 'application/json', ...init.headers }, signal: AbortSignal.timeout(12_000) }) }
    catch (error) { throw new AppError(502, 'PAYOUT_PROVIDER_UNCERTAIN', error instanceof Error ? `RazorpayX request outcome is unknown: ${error.message}` : 'RazorpayX request outcome is unknown.') }
    const body: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      const parsed = providerResponseSchema.safeParse(body)
      const uncertain = response.status === 409 || response.status >= 500
      throw new AppError(uncertain ? 502 : 422, uncertain ? 'PAYOUT_PROVIDER_UNCERTAIN' : 'PAYOUT_PROVIDER_REJECTED', parsed.success ? parsed.data.error?.description ?? 'RazorpayX rejected the request.' : 'RazorpayX rejected the request.')
    }
    return body
  }

  async createContact(input: ProviderContactInput) {
    const body = await this.request('/contacts', { method: 'POST', body: JSON.stringify({ name: input.name, email: input.email, contact: input.phone, type: 'vendor', reference_id: input.ownerReference, notes: { saasium_owner_id: input.ownerReference } }) })
    const parsed = providerResponseSchema.safeParse(body)
    if (!parsed.success) throw new AppError(502, 'PAYOUT_PROVIDER_INVALID_RESPONSE', 'RazorpayX returned an invalid contact response.')
    return { id: parsed.data.id }
  }

  async createFundAccount(input: ProviderFundAccountInput) {
    const details = input.accountType === 'bank'
      ? { account_type: 'bank_account', bank_account: { name: input.accountHolderName, ifsc: input.ifsc, account_number: input.accountNumber } }
      : { account_type: 'vpa', vpa: { address: input.upiId } }
    const body = await this.request('/fund_accounts', { method: 'POST', body: JSON.stringify({ contact_id: input.contactId, ...details }) })
    const parsed = providerResponseSchema.safeParse(body)
    if (!parsed.success) throw new AppError(502, 'PAYOUT_PROVIDER_INVALID_RESPONSE', 'RazorpayX returned an invalid fund account response.')
    return { id: parsed.data.id, active: parsed.data.active ?? parsed.data.status === 'active' }
  }

  async createPayout(input: ProviderPayoutInput): Promise<ProviderPayout> {
    const body = await this.request('/payouts', { method: 'POST', headers: { 'X-Payout-Idempotency': input.idempotencyKey }, body: JSON.stringify({
      account_number: env.RAZORPAYX_ACCOUNT_NUMBER, amount: input.amountPaise, currency: input.currency,
      mode: input.mode, purpose: 'payout', fund_account_id: input.fundAccountId, queue_if_low_balance: false,
      reference_id: input.referenceId.slice(0, 40), narration: 'SaaSium earning payout', notes: { saasium_withdrawal_id: input.referenceId },
    }) })
    return this.mapPayout(body)
  }

  async getPayoutStatus(providerPayoutId: string): Promise<ProviderPayout> {
    return this.mapPayout(await this.request(`/payouts/${encodeURIComponent(providerPayoutId)}`))
  }

  async findPayoutsByReference(referenceId: string): Promise<ProviderPayout[]> {
    const query = new URLSearchParams({ account_number: env.RAZORPAYX_ACCOUNT_NUMBER!, reference_id: referenceId, count: '100' })
    const body = await this.request(`/payouts?${query.toString()}`)
    const parsed = providerCollectionSchema.safeParse(body)
    if (!parsed.success) throw new AppError(502, 'PAYOUT_PROVIDER_INVALID_RESPONSE', 'RazorpayX returned an invalid payout list.')
    return parsed.data.items.filter((item) => item.reference_id === referenceId).map((item) => this.mapPayout(item))
  }

  verifyWebhook(rawBody: Buffer, signature: string, eventId: string): VerifiedPayoutEvent {
    if (!env.RAZORPAYX_WEBHOOK_SECRET) throw new AppError(503, 'PAYOUT_WEBHOOK_NOT_CONFIGURED', 'RazorpayX webhook secret is not configured.')
    const expected = createHmac('sha256', env.RAZORPAYX_WEBHOOK_SECRET).update(rawBody).digest()
    const supplied = /^[\da-f]{64}$/i.test(signature) ? Buffer.from(signature, 'hex') : Buffer.alloc(0)
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw new AppError(401, 'INVALID_PAYOUT_WEBHOOK_SIGNATURE', 'Payout webhook signature is invalid.')
    let eventPayload: { event?: unknown; payload?: { payout?: { entity?: { id?: unknown; status?: unknown; failure_reason?: unknown; reference_id?: unknown; notes?: Record<string, unknown> } } } }
    try { eventPayload = JSON.parse(rawBody.toString('utf8')) as typeof eventPayload }
    catch { throw new AppError(400, 'INVALID_PAYOUT_WEBHOOK', 'Payout webhook body must be valid JSON.') }
    const payout = eventPayload.payload?.payout?.entity
    if (!eventId || eventId.length > 180 || typeof eventPayload.event !== 'string' || eventPayload.event.length > 100 || !payout || typeof payout.id !== 'string' || payout.id.length > 160 || typeof payout.status !== 'string') throw new AppError(400, 'INVALID_PAYOUT_WEBHOOK', 'Payout webhook payload is incomplete.')
    const candidateReference = typeof payout.reference_id === 'string' ? payout.reference_id : typeof payout.notes?.saasium_withdrawal_id === 'string' ? payout.notes.saasium_withdrawal_id : null
    const referenceId = candidateReference && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(candidateReference) ? candidateReference : null
    return { eventId, eventType: eventPayload.event, payoutId: payout.id, referenceId, status: payoutStatuses.has(payout.status as ProviderPayout['status']) ? payout.status as ProviderPayout['status'] : 'processing', failureReason: typeof payout.failure_reason === 'string' ? payout.failure_reason.slice(0, 500) : null }
  }

  private mapPayout(body: unknown): ProviderPayout {
    const parsed = providerResponseSchema.safeParse(body)
    if (!parsed.success) throw new AppError(502, 'PAYOUT_PROVIDER_INVALID_RESPONSE', 'RazorpayX returned an invalid payout response.')
    const status = parsed.data.status ?? 'processing'
    return { id: parsed.data.id, status: payoutStatuses.has(status as ProviderPayout['status']) ? status as ProviderPayout['status'] : 'processing', failureReason: parsed.data.error?.description ?? parsed.data.error?.reason ?? null }
  }
}
