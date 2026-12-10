import { env } from '../../../config/env.js'
import { AppError } from '../../../shared/errors.js'
import type { PayoutProvider } from './payout-provider.interface.js'
import { RazorpayXPayoutProvider } from './providers/razorpayx.provider.js'

export function getPayoutProvider(): PayoutProvider {
  if (!env.WALLET_PAYOUTS_ENABLED || !env.WALLET_PAYOUT_FLOW_APPROVED) throw new AppError(503, 'PAYOUTS_DISABLED', 'Withdrawals are disabled until the payout flow is approved and enabled.')
  if (!env.RAZORPAYX_KEY_ID || !env.RAZORPAYX_KEY_SECRET || !env.RAZORPAYX_ACCOUNT_NUMBER) throw new AppError(503, 'PAYOUT_PROVIDER_NOT_CONFIGURED', 'RazorpayX payout credentials are not configured.')
  return new RazorpayXPayoutProvider()
}
