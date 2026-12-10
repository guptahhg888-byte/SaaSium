import { Router } from 'express'
import { asc, eq, and } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../../db/client.js'
import { actions, businessTypeActions, businessTypes } from '../../db/schema.js'
import { AppError } from '../../shared/errors.js'
import { asyncHandler } from '../../shared/async-handler.js'
import { requireAdmin } from '../../middleware/auth.js'

export const businessTypesRouter = Router()
businessTypesRouter.get('/admin', requireAdmin, asyncHandler(async (request, response) => {
  const query = z.object({ entityType: z.enum(['person', 'business']).optional() }).safeParse(request.query)
  if (!query.success) throw new AppError(400, 'VALIDATION_ERROR', 'entityType must be person or business.')
  const data = await db.select({ id: businessTypes.id, key: businessTypes.key, label: businessTypes.label, entityType: businessTypes.entityType, parentId: businessTypes.parentId, templateKey: businessTypes.templateKey, walletAccess: businessTypes.walletAccess, cmsAccess: businessTypes.cmsAccess, isActive: businessTypes.isActive })
    .from(businessTypes)
    .where(query.data.entityType ? eq(businessTypes.entityType, query.data.entityType) : undefined)
    .orderBy(asc(businessTypes.entityType), asc(businessTypes.sortOrder), asc(businessTypes.label))
  response.json({ data })
}))

businessTypesRouter.get('/', asyncHandler(async (request, response) => {
  const query = z.object({ entityType: z.enum(['person', 'business']) }).safeParse(request.query)
  if (!query.success) throw new AppError(400, 'VALIDATION_ERROR', 'entityType must be person or business.')
  const data = await db.select({ id: businessTypes.id, key: businessTypes.key, label: businessTypes.label, description: businessTypes.description, entityType: businessTypes.entityType, templateKey: businessTypes.templateKey, parentId: businessTypes.parentId, sortOrder: businessTypes.sortOrder, walletAccess: businessTypes.walletAccess, cmsAccess: businessTypes.cmsAccess })
    .from(businessTypes).where(and(eq(businessTypes.entityType, query.data.entityType), eq(businessTypes.isActive, true))).orderBy(asc(businessTypes.sortOrder), asc(businessTypes.label))
  response.json({ data })
}))

businessTypesRouter.patch('/admin/:businessTypeId/features', requireAdmin, asyncHandler(async (request, response) => {
  const params = z.object({ businessTypeId: z.uuid() }).safeParse(request.params)
  const body = z.object({ walletAccess: z.boolean(), cmsAccess: z.boolean() }).strict().safeParse(request.body)
  if (!params.success || !body.success) throw new AppError(400, 'VALIDATION_ERROR', 'Business type ID and feature flags are required.')
  if (body.data.walletAccess) {
    const [booking] = await db.select({ id: businessTypeActions.actionId }).from(businessTypeActions).innerJoin(actions, eq(actions.id, businessTypeActions.actionId))
      .where(and(eq(businessTypeActions.businessTypeId, params.data.businessTypeId), eq(businessTypeActions.isEnabled, true), eq(actions.key, 'book_appointment'), eq(actions.isActive, true))).limit(1)
    if (!booking) throw new AppError(400, 'BOOKING_ACTION_REQUIRED', 'Wallet access requires booking appointment to be enabled for this business type.')
  }
  const [updated] = await db.update(businessTypes).set(body.data).where(eq(businessTypes.id, params.data.businessTypeId)).returning({ id: businessTypes.id, key: businessTypes.key, walletAccess: businessTypes.walletAccess, cmsAccess: businessTypes.cmsAccess })
  if (!updated) throw new AppError(404, 'BUSINESS_TYPE_NOT_FOUND', 'Business type was not found.')
  response.json({ data: updated })
}))
