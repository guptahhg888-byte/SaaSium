import { Router } from 'express'
import { asyncHandler } from '../../shared/async-handler.js'
import { AppError } from '../../shared/errors.js'
import { requireSameOrigin } from '../../middleware/auth.js'
import { getPublicProfile } from '../profiles/profiles.service.js'
import { appointmentInputSchema, availabilityQuerySchema } from '../booking/booking.schemas.js'
import { createAppointment, listAvailableSlots } from '../booking/booking.service.js'
import { z } from 'zod'

export const publicVCardRouter = Router()
publicVCardRouter.get('/:slug/availability', asyncHandler(async (request, response) => {
  const params = z.object({ slug: z.string().min(1) }).safeParse(request.params)
  const query = availabilityQuerySchema.safeParse(request.query)
  if (!params.success || !query.success) throw new AppError(400, 'VALIDATION_ERROR', 'Choose a clinic location, service, and valid date.')
  response.json({ data: await listAvailableSlots(params.data.slug, query.data) })
}))
publicVCardRouter.post('/:slug/appointments', requireSameOrigin, asyncHandler(async (request, response) => {
  const params = z.object({ slug: z.string().min(1) }).safeParse(request.params)
  const payload = appointmentInputSchema.safeParse(request.body)
  if (!params.success || !payload.success) throw new AppError(400, 'VALIDATION_ERROR', 'Enter your contact details and choose an available appointment time.')
  response.status(201).json({ data: await createAppointment(params.data.slug, payload.data) })
}))
publicVCardRouter.get('/:slug', asyncHandler(async (request, response) => {
  const slug = request.params.slug
  const profile = await getPublicProfile(Array.isArray(slug) ? slug[0] ?? '' : slug ?? '')
  if (!profile) { response.status(404).json({ error: { code: 'PROFILE_NOT_FOUND', message: 'This profile is unavailable.' } }); return }
  response.json({ data: profile })
}))
publicVCardRouter.get('/:slug/complete', asyncHandler(async (request, response) => {
  const slug = request.params.slug
  const profile = await getPublicProfile(Array.isArray(slug) ? slug[0] ?? '' : slug ?? '', true)
  if (!profile) { response.status(404).json({ error: { code: 'PROFILE_NOT_FOUND', message: 'This profile is unavailable.' } }); return }
  response.json({ data: profile })
}))
