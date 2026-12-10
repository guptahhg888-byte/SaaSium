import type { Request } from 'express'

export interface AuthenticatedRequest extends Request {
  userId?: string
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown; requestId?: string }
}
