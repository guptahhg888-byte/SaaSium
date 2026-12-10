import { describe, expect, it } from 'vitest'
import { slugify } from '../shared/slug.js'
import { profileWriteSchema } from '../modules/profiles/profile.schemas.js'
import { calculateEarningAmounts, isEarningReleaseEligible, nextCalendarDayStart } from '../modules/wallet/wallet-calculations.js'
import { payoutAccountInputSchema, withdrawalRequestSchema } from '../modules/wallet/wallet.schemas.js'

describe('profile input rules', () => {
  it('normalizes user-entered slugs into stable URL keys', () => {
    expect(slugify('Blue Orchid Café')).toBe('blue-orchid-cafe')
    expect(slugify('  --  ')).toBe('card-profile')
  })

  it('accepts a minimal draft and rejects an unsupported entity type', () => {
    const businessTypeId = 'd15f6888-462d-464b-a2e6-c3e1d22bb15c'
    expect(profileWriteSchema.safeParse({ entityType: 'business', businessTypeId }).success).toBe(true)
    expect(profileWriteSchema.safeParse({ entityType: 'organization', businessTypeId }).success).toBe(false)
  })
})

describe('wallet calculations', () => {
  it('calculates commission and net earnings in integer paise', () => {
    expect(calculateEarningAmounts(20_000, 250, 300, 100)).toEqual({
      gross: 20_000n, commission: 500n, gatewayFee: 300n, tax: 100n, net: 19_100n,
    })
  })

  it('sets T+1 to the next calendar day at midnight in the configured timezone', () => {
    expect(nextCalendarDayStart(new Date('2025-01-01T20:00:00.000Z'), 'Asia/Kolkata').toISOString()).toBe('2025-01-02T18:30:00.000Z')
  })

  it('requires pending status, elapsed T+1 and available provider funds before release', () => {
    const now = new Date('2025-01-03T00:00:00.000Z')
    const due = new Date('2025-01-02T18:30:00.000Z')
    expect(isEarningReleaseEligible({ status: 'pending', expectedReleaseAt: due, fundsAvailableAt: due }, now)).toBe(true)
    expect(isEarningReleaseEligible({ status: 'pending', expectedReleaseAt: due, fundsAvailableAt: null }, now)).toBe(false)
    expect(isEarningReleaseEligible({ status: 'pending', expectedReleaseAt: due, fundsAvailableAt: new Date('2025-01-04T00:00:00Z') }, now)).toBe(false)
    expect(isEarningReleaseEligible({ status: 'on_hold', expectedReleaseAt: due, fundsAvailableAt: due }, now)).toBe(false)
  })

  it('accepts only integer-paise withdrawal requests with an owned account identifier', () => {
    const request = { amountPaise: 50_000, payoutAccountId: 'e53cd100-510c-4d90-a4fb-b6874df85608' }
    expect(withdrawalRequestSchema.safeParse(request).success).toBe(true)
    expect(withdrawalRequestSchema.safeParse({ ...request, amountPaise: 500.5 }).success).toBe(false)
    expect(withdrawalRequestSchema.safeParse({ ...request, ownerId: 'another-user' }).success).toBe(false)
  })

  it('validates bank and UPI payout account inputs', () => {
    expect(payoutAccountInputSchema.safeParse({ accountType: 'bank', accountHolderName: 'Clinic Owner', accountNumber: '1234567890', ifsc: 'ABCD0123456' }).success).toBe(true)
    expect(payoutAccountInputSchema.safeParse({ accountType: 'upi', accountHolderName: 'Clinic Owner', upiId: 'owner@example' }).success).toBe(true)
    expect(payoutAccountInputSchema.safeParse({ accountType: 'bank', accountHolderName: 'Clinic Owner', accountNumber: '12345', ifsc: 'invalid' }).success).toBe(false)
  })
})
