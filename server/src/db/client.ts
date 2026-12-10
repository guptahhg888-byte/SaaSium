import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { env } from '../config/env.js'
import * as schema from './schema.js'

export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10, ssl: env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined })
export const db = drizzle(pool, { schema })
