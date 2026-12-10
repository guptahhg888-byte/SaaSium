import { AppError } from '../../shared/errors.js'

export interface EarningAmounts {
  gross: bigint
  commission: bigint
  gatewayFee: bigint
  tax: bigint
  net: bigint
}

export function calculateEarningAmounts(grossPaise: number, commissionBps: number, gatewayFeePaise = 0, taxPaise = 0): EarningAmounts {
  if (!Number.isSafeInteger(grossPaise) || grossPaise <= 0) throw new AppError(400, 'INVALID_EARNING_AMOUNT', 'Gross amount must be a positive integer amount in paise.')
  if (!Number.isSafeInteger(commissionBps) || commissionBps < 0 || commissionBps > 10_000) throw new AppError(400, 'INVALID_COMMISSION_RATE', 'Commission must be between 0 and 10000 basis points.')
  if (!Number.isSafeInteger(gatewayFeePaise) || gatewayFeePaise < 0) throw new AppError(400, 'INVALID_EARNING_AMOUNT', 'Gateway fee must be a non-negative integer amount in paise.')
  if (!Number.isSafeInteger(taxPaise) || taxPaise < 0) throw new AppError(400, 'INVALID_EARNING_AMOUNT', 'Tax must be a non-negative integer amount in paise.')
  const gross = BigInt(grossPaise)
  const gatewayFee = BigInt(gatewayFeePaise)
  const tax = BigInt(taxPaise)
  if (gatewayFee + tax >= gross) throw new AppError(400, 'INVALID_EARNING_FEES', 'Payment fees and tax must be lower than the gross amount.')
  const commission = gross * BigInt(commissionBps) / 10_000n
  const net = gross - commission - gatewayFee - tax
  if (net <= 0n) throw new AppError(400, 'EARNING_NOT_POSITIVE', 'The calculated net earning must be greater than zero.')
  return { gross, commission, gatewayFee, tax, net }
}

export function nextCalendarDayStart(date: Date, timeZone: string): Date {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map(({ type, value }) => [type, value]))
  const nextDate = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + 1, 12))
  const localDate = nextDate.toISOString().slice(0, 10)
  const target = Date.parse(`${localDate}T00:00:00Z`)
  let candidate = target
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const local = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(candidate)).map(({ type, value }) => [type, value]))
    const represented = Date.UTC(Number(local.year), Number(local.month) - 1, Number(local.day), Number(local.hour), Number(local.minute), Number(local.second))
    const delta = target - represented
    if (!delta) break
    candidate += delta
  }
  return new Date(candidate)
}

export function isEarningReleaseEligible(earning: { status: string; expectedReleaseAt: Date; fundsAvailableAt: Date | null }, now: Date): boolean {
  return earning.status === 'pending' && earning.expectedReleaseAt <= now && earning.fundsAvailableAt !== null && earning.fundsAvailableAt <= now
}
