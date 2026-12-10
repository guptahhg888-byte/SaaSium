export interface ProviderContactInput { name: string; email: string; phone: string; ownerReference: string }
export interface ProviderFundAccountInput { contactId: string; accountType: 'bank' | 'upi'; accountHolderName: string; accountNumber?: string; ifsc?: string; upiId?: string }
export interface ProviderPayoutInput { fundAccountId: string; amountPaise: number; currency: string; mode: 'IMPS' | 'UPI'; idempotencyKey: string; referenceId: string }
export interface ProviderPayout { id: string; status: 'queued' | 'pending' | 'processing' | 'processed' | 'rejected' | 'reversed' | 'failed' | 'cancelled'; failureReason: string | null }
export interface VerifiedPayoutEvent { eventId: string; eventType: string; payoutId: string; referenceId: string | null; status: ProviderPayout['status']; failureReason: string | null }

export interface PayoutProvider {
  createContact(input: ProviderContactInput): Promise<{ id: string }>
  createFundAccount(input: ProviderFundAccountInput): Promise<{ id: string; active: boolean }>
  createPayout(input: ProviderPayoutInput): Promise<ProviderPayout>
  getPayoutStatus(providerPayoutId: string): Promise<ProviderPayout>
  findPayoutsByReference(referenceId: string): Promise<ProviderPayout[]>
  verifyWebhook(rawBody: Buffer, signature: string, eventId: string): VerifiedPayoutEvent
}
