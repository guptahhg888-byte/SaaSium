import { createHmac, randomBytes } from 'node:crypto'
import argon2 from 'argon2'
import { and, eq, gt, lt } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { sessions, users } from '../../db/schema.js'
import { AppError } from '../../shared/errors.js'
import { env } from '../../config/env.js'

const sessionDurationMs = 1000 * 60 * 60 * 24 * 30
const tokenHash = (token: string) => createHmac('sha256', env.SESSION_SECRET).update(token).digest('hex')

async function establishSession(userId: string, response: import('express').Response): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()))
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + sessionDurationMs)
  await db.insert(sessions).values({ userId, tokenHash: tokenHash(token), expiresAt })
  response.cookie(env.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: env.SESSION_COOKIE_SAME_SITE,
    secure: env.NODE_ENV === 'production' || env.SESSION_COOKIE_SAME_SITE === 'none',
    path: '/',
    domain: env.COOKIE_DOMAIN || undefined,
    expires: expiresAt,
  })
}

export async function login(input: { email: string; password: string }, response: import('express').Response) {
  const [user] = await db.select().from(users).where(eq(users.email, input.email.toLowerCase())).limit(1)
  if (!user || user.status !== 'active' || !(await argon2.verify(user.passwordHash, input.password))) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
  await establishSession(user.id, response)
  return { id: user.id, email: user.email, fullName: user.fullName, role: user.role }
}

export async function logout(token: string | undefined, response: import('express').Response): Promise<void> {
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)))
  response.clearCookie(env.SESSION_COOKIE_NAME, { httpOnly: true, secure: env.NODE_ENV === 'production' || env.SESSION_COOKIE_SAME_SITE === 'none', sameSite: env.SESSION_COOKIE_SAME_SITE, path: '/', domain: env.COOKIE_DOMAIN || undefined })
}

export async function findSessionUser(token: string | undefined) {
  if (!token) return null
  const [session] = await db.select({ userId: sessions.userId }).from(sessions)
    .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date()))).limit(1)
  if (!session) return null
  const [user] = await db.select({ id: users.id, email: users.email, fullName: users.fullName, status: users.status })
    .from(users).where(eq(users.id, session.userId)).limit(1)
  if (!user || user.status !== 'active') return null
  return { id: user.id, email: user.email, fullName: user.fullName }
}
