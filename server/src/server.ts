import { app } from './app.js'
import { env } from './config/env.js'
import { pool } from './db/client.js'
import { logger } from './shared/logger.js'
import { runEarningsReleaseJob } from './modules/wallet/earnings-release.service.js'
import { runPayoutReconciliationJob } from './modules/wallet/withdrawals.service.js'

try {
  await pool.query('select 1')
  const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, 'SaaSium API listening'))
  void runEarningsReleaseJob()
  const earningsReleaseTimer = setInterval(() => { void runEarningsReleaseJob() }, env.WALLET_RELEASE_INTERVAL_MS)
  void runPayoutReconciliationJob()
  const payoutReconciliationTimer = setInterval(() => { void runPayoutReconciliationJob() }, env.WALLET_PAYOUT_RECONCILE_INTERVAL_MS)
  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down API')
    clearInterval(earningsReleaseTimer)
    clearInterval(payoutReconciliationTimer)
    server.close(() => { void pool.end().finally(() => process.exit(0)) })
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
} catch (error) {
  logger.fatal({ err: error }, 'Could not connect to PostgreSQL')
  await pool.end()
  process.exitCode = 1
}
