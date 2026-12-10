import 'dotenv/config'
import { z } from 'zod'

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  FRONTEND_URL: z.url(),
  PUBLIC_PROFILE_BASE_URL: z.url().optional(),
  COOKIE_DOMAIN: z.string().optional().default(''),
  SESSION_COOKIE_NAME: z.string().min(1).default('saasium_session'),
  SESSION_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  WALLET_COMMISSION_BPS: z.coerce.number().int().min(0).max(10_000).default(0),
  WALLET_COMMISSION_VERSION: z.string().trim().min(1).max(40).default('v1'),
  WALLET_RELEASE_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  WALLET_RELEASE_INTERVAL_MS: z.coerce.number().int().min(10_000).default(60_000),
  WALLET_PAYOUT_RECONCILE_INTERVAL_MS: z.coerce.number().int().min(30_000).default(300_000),
  WALLET_MIN_WITHDRAWAL_PAISE: z.coerce.number().int().min(1).default(10_000),
  WALLET_MAX_WITHDRAWAL_PAISE: z.coerce.number().int().min(1).default(50_000_000),
  WALLET_PAYOUTS_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  WALLET_PAYOUT_FLOW_APPROVED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  WALLET_ENCRYPTION_KEY: z.string().regex(/^[\da-fA-F]{64}$/).optional(),
  RAZORPAYX_KEY_ID: z.string().optional(),
  RAZORPAYX_KEY_SECRET: z.string().optional(),
  RAZORPAYX_ACCOUNT_NUMBER: z.string().optional(),
  RAZORPAYX_WEBHOOK_SECRET: z.string().optional(),
})

export const env = environmentSchema.parse(process.env)
