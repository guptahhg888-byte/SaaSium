import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { db } from '../../db/client.js'
import { subscriptionInquiries } from '../../db/schema.js'
import { requireSameOrigin } from '../../middleware/auth.js'
import { asyncHandler } from '../../shared/async-handler.js'
import { AppError } from '../../shared/errors.js'

const inquiryLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
})

const inquirySchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  businessName: z.string().trim().max(180).default(''),
  email: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
  phone: z.string().trim().min(7).max(40),
  profession: z.string().trim().min(2).max(120),
  plan: z.enum(['vcard', 'booking_site', 'help']),
  consent: z.literal(true),
})

export const subscriptionInquiriesRouter = Router()

subscriptionInquiriesRouter.post('/', requireSameOrigin, inquiryLimiter, asyncHandler(async (request, response) => {
  const parsed = inquirySchema.safeParse(request.body)
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_SUBSCRIPTION_INQUIRY', 'Please check your details and consent before sending.', z.flattenError(parsed.error))
  }

  await db.insert(subscriptionInquiries).values({
    fullName: parsed.data.fullName,
    businessName: parsed.data.businessName || null,
    email: parsed.data.email,
    phone: parsed.data.phone,
    profession: parsed.data.profession,
    plan: parsed.data.plan,
    consent: parsed.data.consent,
  })

  response.status(201).json({ data: { status: 'received' } })
}))
