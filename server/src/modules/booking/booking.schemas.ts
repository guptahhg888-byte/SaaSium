import { z } from 'zod'

export const availabilityQuerySchema = z.object({
  locationId: z.uuid(),
  serviceId: z.string().trim().min(1).max(80),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export const appointmentInputSchema = z.object({
  locationId: z.uuid(),
  serviceId: z.string().trim().min(1).max(80),
  startsAt: z.iso.datetime({ offset: true }),
  patientName: z.string().trim().min(2).max(160),
  patientPhone: z.string().trim().min(7).max(40),
  patientEmail: z.union([z.email().max(320), z.literal('')]).optional(),
  note: z.string().trim().max(1000).optional(),
})

export const closureInputSchema = z.object({
  locationId: z.uuid(),
  startsAtLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/),
  endsAtLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/),
  reason: z.string().trim().max(180).optional(),
})
