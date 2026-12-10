import { z } from 'zod'

export const onboardingSchema = z.object({
  fullName: z.string().min(2), email: z.email(), password: z.string().min(8),
  entityType: z.enum(['person', 'business']), category: z.string().min(1), businessTypeId: z.string().min(1), businessTypeLabel: z.string(), templateKey: z.string(), displayName: z.string().min(2),
  professionalTitle: z.string(), organizationName: z.string(), description: z.string().max(250), experience: z.string(),
  phone: z.string().min(7), whatsapp: z.string(), usePhoneForWhatsapp: z.boolean(), businessEmail: z.string(),
  website: z.string(), address: z.string(), city: z.string(), state: z.string(), country: z.string(), mapsUrl: z.string(),
  slug: z.string().min(3).max(48).regex(/^[a-z0-9-]+$/), theme: z.string(), enabledActions: z.array(z.string()), actionUrls: z.record(z.string(), z.string()), showCompleteProfile: z.boolean(),
  payoutAccountHolderName: z.string(), payoutAccountNumber: z.string(), payoutIfsc: z.string(),
  doctorSections: z.array(z.any()),
  doctorLocations: z.array(z.any()),
})
