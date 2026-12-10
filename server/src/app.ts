import express, { type ErrorRequestHandler } from 'express'
import cors from 'cors'
import { pinoHttp } from 'pino-http'
import { randomUUID } from 'node:crypto'
import { env } from './config/env.js'
import { apiRouter } from './routes.js'
import { optionalAuth } from './middleware/auth.js'
import { AppError } from './shared/errors.js'
import { logger } from './shared/logger.js'

export const app = express()
app.disable('x-powered-by')
app.use(pinoHttp({ logger, genReqId: (request) => request.headers['x-request-id']?.toString() || randomUUID() }))
app.use(cors({ origin: env.FRONTEND_URL, credentials: true, methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-Requested-With', 'X-CSRF-Token', 'Idempotency-Key', 'X-Razorpay-Signature', 'X-Razorpay-Event-Id'] }))
app.use(express.json({ limit: '1mb', strict: true, verify: (request, _response, body) => { (request as typeof request & { rawBody?: Buffer }).rawBody = Buffer.from(body) } }))
app.get('/health', (_request, response) => response.json({ data: { status: 'ok' } }))
app.use('/api/v1', optionalAuth, apiRouter)
app.use((_request, response) => response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } }))

const errorHandler: ErrorRequestHandler = (error: unknown, request, response, _next) => {
  const requestId = (request as typeof request & { id?: string }).id
  if (error instanceof AppError) {
    response.status(error.statusCode).json({ error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}), ...(requestId ? { requestId } : {}) } })
    return
  }
  if (typeof error === 'object' && error !== null && 'status' in error && error.status === 400 && 'type' in error && error.type === 'entity.parse.failed') {
    response.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.', ...(requestId ? { requestId } : {}) } })
    return
  }
  logger.error({ err: error, requestId }, 'Unhandled API error')
  response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', ...(requestId ? { requestId } : {}) } })
}
app.use(errorHandler)
