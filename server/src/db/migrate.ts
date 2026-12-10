import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { db, pool } from './client.js'
import { logger } from '../shared/logger.js'

try { await migrate(db, { migrationsFolder: './drizzle' }); logger.info('Database migrations applied') }
catch (error) { logger.error({ err: error }, 'Database migration failed'); process.exitCode = 1 }
finally { await pool.end() }
