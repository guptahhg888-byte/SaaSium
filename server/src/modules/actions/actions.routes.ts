import { Router } from 'express'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { actions, businessTypeActions, businessTypes } from '../../db/schema.js'
import { AppError } from '../../shared/errors.js'
import { asyncHandler } from '../../shared/async-handler.js'

export const actionsRouter = Router()
actionsRouter.get('/', asyncHandler(async (request, response) => {
  const query = z.object({ entityType: z.enum(['person', 'business']), businessTypeId: z.uuid() }).safeParse(request.query)
  if (!query.success) throw new AppError(400, 'VALIDATION_ERROR', 'entityType and businessTypeId are required.')
  const [businessType] = await db.select({ id: businessTypes.id }).from(businessTypes).where(and(eq(businessTypes.id, query.data.businessTypeId), eq(businessTypes.entityType, query.data.entityType), eq(businessTypes.isActive, true))).limit(1)
  if (!businessType) throw new AppError(404, 'BUSINESS_TYPE_NOT_FOUND', 'Business type was not found.')
  const rows = await db.select({ id: actions.id, key: actions.key, label: actions.label, description: actions.description, iconKey: actions.iconKey, destinationKind: actions.destinationKind, isCore: actions.isCore, defaultEnabled: businessTypeActions.isDefault, required: sql<boolean>`${actions.isRequired} OR ${businessTypeActions.isRequired}`, sortOrder: businessTypeActions.sortOrder, labelOverride: businessTypeActions.labelOverride })
    .from(businessTypeActions).innerJoin(actions, eq(actions.id, businessTypeActions.actionId))
    .where(and(eq(businessTypeActions.businessTypeId, businessType.id), eq(businessTypeActions.isEnabled, true), eq(actions.isActive, true)))
    .orderBy(asc(businessTypeActions.sortOrder), asc(actions.sortOrder))
  response.json({ data: rows.map(({ labelOverride, ...action }) => ({ ...action, label: labelOverride ?? action.label })) })
}))
