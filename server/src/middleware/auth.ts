import type { NextFunction, Request, Response } from 'express'
import { env } from '../config/env.js'
import { findSessionUser } from '../modules/auth/auth.service.js'
import { AppError } from '../shared/errors.js'
import type { AuthenticatedRequest } from '../shared/types.js'
import { readCookie } from '../shared/cookies.js'
import { db } from '../db/client.js'
import { users } from '../db/schema.js'
import { eq } from 'drizzle-orm'

export async function optionalAuth(request: AuthenticatedRequest, _response: Response, next: NextFunction): Promise<void> {
  try {
    const token = readCookie(request, env.SESSION_COOKIE_NAME)
    const user = await findSessionUser(token)
    if (user) request.userId = user.id
    next()
  } catch (error) { next(error) }
}

export function requireAuth(request: AuthenticatedRequest, _response: Response, next: NextFunction): void {
  if (!request.userId) { next(new AppError(401, 'AUTH_REQUIRED', 'Sign in to continue.')); return }
  next()
}

export async function requireAdmin(request: AuthenticatedRequest, _response: Response, next: NextFunction): Promise<void> {
  if (!request.userId) { next(new AppError(401, 'AUTH_REQUIRED', 'Sign in to continue.')); return }
  try {
    const [user] = await db.select({ role: users.role }).from(users).where(eq(users.id, request.userId)).limit(1)
    if (!user || user.role !== 'admin') { next(new AppError(403, 'ADMIN_REQUIRED', 'Administrator access is required.')); return }
    next()
  } catch (error) { next(error) }
}

export function requireSameOrigin(request: Request, _response: Response, next: NextFunction): void {
  const origin = request.get('origin')
  if (origin && origin !== env.FRONTEND_URL) { next(new AppError(403, 'INVALID_ORIGIN', 'Request origin is not allowed.')); return }
  next()
}
