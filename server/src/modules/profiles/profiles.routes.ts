import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../shared/async-handler.js'
import { AppError } from '../../shared/errors.js'
import { requireAdmin, requireAuth, requireSameOrigin } from '../../middleware/auth.js'
import type { AuthenticatedRequest } from '../../shared/types.js'
import { profileWriteSchema, slugAvailabilitySchema } from './profile.schemas.js'
import { getOwnedProfile, isSlugAvailable, listAllProfiles, listOwnedProfiles, publishProfile, saveProfile } from './profiles.service.js'
import { createClosure, deleteClosure, listAppointments, listClosures } from '../booking/booking.service.js'
import { closureInputSchema } from '../booking/booking.schemas.js'

export const profilesRouter = Router()
const ownerId = (request: AuthenticatedRequest) => request.userId!
const validateWrite = (input: unknown) => {
  const result = profileWriteSchema.safeParse(input)
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', 'Profile information is invalid.', z.treeifyError(result.error))
  return result.data
}

profilesRouter.use(requireAuth)
profilesRouter.get('/slug-availability', asyncHandler(async (request, response) => {
  const query = slugAvailabilitySchema.safeParse(request.query)
  if (!query.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide a slug with at least three letters or numbers.')
  response.json({ data: await isSlugAvailable(query.data.slug, query.data.excludeProfileId) })
}))
profilesRouter.get('/admin/all', requireAdmin, asyncHandler(async (_request, response) => response.json({ data: await listAllProfiles() })))
profilesRouter.get('/', asyncHandler(async (request, response) => response.json({ data: await listOwnedProfiles(ownerId(request as AuthenticatedRequest)) })))
profilesRouter.post('/', requireSameOrigin, asyncHandler(async (request, response) => {
  const profile = await saveProfile(ownerId(request as AuthenticatedRequest), validateWrite(request.body))
  response.status(201).json({ data: profile })
}))
profilesRouter.get('/:profileId', asyncHandler(async (request, response) => {
  const id = z.uuid().safeParse(request.params.profileId)
  if (!id.success) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
  response.json({ data: await getOwnedProfile(ownerId(request as AuthenticatedRequest), id.data) })
}))
profilesRouter.get('/:profileId/appointments', asyncHandler(async (request, response) => {
  const id = z.uuid().safeParse(request.params.profileId)
  if (!id.success) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
  response.json({ data: await listAppointments(ownerId(request as AuthenticatedRequest), id.data) })
}))
profilesRouter.get('/:profileId/locations/:locationId/closures', asyncHandler(async (request, response) => {
  const ids = z.object({ profileId: z.uuid(), locationId: z.uuid() }).safeParse(request.params)
  if (!ids.success) throw new AppError(404, 'LOCATION_NOT_FOUND', 'Clinic location not found.')
  response.json({ data: await listClosures(ownerId(request as AuthenticatedRequest), ids.data.profileId, ids.data.locationId) })
}))
profilesRouter.post('/:profileId/locations/:locationId/closures', requireSameOrigin, asyncHandler(async (request, response) => {
  const ids = z.object({ profileId: z.uuid(), locationId: z.uuid() }).safeParse(request.params)
  const payload = closureInputSchema.safeParse({ ...request.body, locationId: request.params.locationId })
  if (!ids.success || !payload.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide a valid closure date and time range.')
  response.status(201).json({ data: await createClosure(ownerId(request as AuthenticatedRequest), ids.data.profileId, payload.data) })
}))
profilesRouter.delete('/:profileId/locations/:locationId/closures/:closureId', requireSameOrigin, asyncHandler(async (request, response) => {
  const ids = z.object({ profileId: z.uuid(), locationId: z.uuid(), closureId: z.uuid() }).safeParse(request.params)
  if (!ids.success) throw new AppError(404, 'CLOSURE_NOT_FOUND', 'Availability closure not found.')
  response.json({ data: await deleteClosure(ownerId(request as AuthenticatedRequest), ids.data.profileId, ids.data.locationId, ids.data.closureId) })
}))
profilesRouter.patch('/:profileId', requireSameOrigin, asyncHandler(async (request, response) => {
  const id = z.uuid().safeParse(request.params.profileId)
  if (!id.success) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
  const profile = await saveProfile(ownerId(request as AuthenticatedRequest), validateWrite(request.body), id.data)
  response.json({ data: profile })
}))
profilesRouter.post('/:profileId/publish', requireSameOrigin, asyncHandler(async (request, response) => {
  const id = z.uuid().safeParse(request.params.profileId)
  if (!id.success) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
  const profile = await publishProfile(ownerId(request as AuthenticatedRequest), id.data)
  response.json({ data: profile })
}))
