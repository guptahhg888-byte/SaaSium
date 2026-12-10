import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { asyncHandler } from '../../shared/async-handler.js'
import { AppError } from '../../shared/errors.js'
import type { AuthenticatedRequest } from '../../shared/types.js'
import { requireAuth, requireSameOrigin } from '../../middleware/auth.js'
import { loginSchema } from './auth.schemas.js'
import { login, logout } from './auth.service.js'
import { db } from '../../db/client.js'
import { users } from '../../db/schema.js'
import { eq } from 'drizzle-orm'
import { env } from '../../config/env.js'
import { readCookie } from '../../shared/cookies.js'

export const authRouter = Router()
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false })
const sessionToken = (request: AuthenticatedRequest) => readCookie(request, env.SESSION_COOKIE_NAME)

authRouter.post('/login', requireSameOrigin, authLimiter, asyncHandler(async (request, response) => {
  const payload = loginSchema.safeParse(request.body)
  if (!payload.success) throw new AppError(400, 'VALIDATION_ERROR', 'Please check your credentials.', z.treeifyError(payload.error))
  const user = await login(payload.data, response)
  response.json({ data: { user } })
}))

authRouter.post('/logout', requireSameOrigin, asyncHandler(async (request, response) => {
  await logout(sessionToken(request as AuthenticatedRequest), response)
  response.status(204).end()
}))

authRouter.get('/me', requireAuth, asyncHandler(async (request, response) => {
  const [user] = await db.select({ id: users.id, email: users.email, fullName: users.fullName, role: users.role }).from(users).where(eq(users.id, (request as AuthenticatedRequest).userId!)).limit(1)
  if (!user) throw new AppError(401, 'SESSION_EXPIRED', 'Sign in again to continue.')
  response.json({ data: { user } })
}))
