import { z } from 'zod'

const nullableText = (limit: number) => z.string().trim().max(limit).nullable().optional()
const webUrl = (limit: number) => z.string().url().max(limit).refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'Only http and https URLs are allowed.')
const actionInput = z.object({
  actionId: z.uuid().optional(), key: z.string().min(1).max(80).optional(), type: z.string().min(1).max(80).optional(),
  label: nullableText(120), destinationUrl: z.string().trim().max(2048).nullable().optional(), url: z.string().trim().max(2048).nullable().optional(),
  value: z.string().trim().max(500).nullable().optional(), configuration: z.record(z.string(), z.unknown()).optional(),
  isVisible: z.boolean().optional(), placement: z.enum(['main', 'secondary']).optional(), priority: z.enum(['primary', 'secondary', 'tertiary']).optional(), sortOrder: z.number().int().min(0).optional(),
}).superRefine((action, context) => {
  if (!(action.actionId || action.key || action.type)) context.addIssue({ code: 'custom', path: ['key'], message: 'An action ID or key is required.' })
  if (action.type === 'email' && action.value && !z.email().safeParse(action.value).success) context.addIssue({ code: 'custom', path: ['value'], message: 'Enter a valid email address.' })
})
const contactInput = z.object({
  id: z.string().optional(), type: z.enum(['phone', 'whatsapp', 'email']), label: nullableText(120), value: z.string().trim().min(1).max(500),
  isPrimary: z.boolean().optional(), isPublic: z.boolean().optional(), sortOrder: z.number().int().min(0).optional(),
}).superRefine((contact, context) => {
  if (contact.type === 'email' && !z.email().safeParse(contact.value).success) context.addIssue({ code: 'custom', path: ['value'], message: 'Enter a valid email address.' })
  if (contact.type !== 'email' && !/^[+\d\s().-]{7,30}$/.test(contact.value)) context.addIssue({ code: 'custom', path: ['value'], message: 'Enter a valid phone number.' })
})
const sectionTypes = ['about', 'service_grid', 'product_catalog', 'featured_menu', 'rooms', 'property_listing', 'practice_areas', 'specialties', 'team', 'qualifications', 'case_studies', 'gallery', 'testimonials', 'business_hours', 'locations', 'amenities', 'expertise', 'contact', 'faq'] as const
const weekDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
const timeRange = z.object({ start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }).refine((range) => range.start < range.end, 'End time must be after start time.')
const openingHoursSchema = z.object({
  weekly: z.record(z.enum(weekDays), z.array(timeRange).max(4)),
}).strict()
const sectionInput = z.object({
  sectionType: z.enum(sectionTypes), title: nullableText(180), subtitle: nullableText(240),
  content: z.record(z.string(), z.unknown()), layout: z.string().trim().min(1).max(40).default('grid'),
  isVisible: z.boolean().default(true), sortOrder: z.number().int().min(0),
}).strict()

export const profileWriteSchema = z.object({
  entityType: z.enum(['person', 'business']), businessTypeId: z.uuid(), businessTypeKey: z.string().optional(), category: z.string().optional(),
  displayName: z.string().trim().min(2).max(160).optional(), professionalTitle: nullableText(180), organizationName: nullableText(180),
  description: nullableText(250), experience: z.union([z.number().int().min(0).max(100), z.string().regex(/^\d{0,3}$/)]).nullable().optional(),
  avatarUrl: webUrl(2048).nullable().optional(), logoUrl: webUrl(2048).nullable().optional(), theme: z.string().trim().min(1).max(48).optional(),
  fullProfileUrl: webUrl(2048).nullable().optional(), showCompleteProfile: z.boolean().optional(), slug: z.string().trim().max(100).optional(),
  contacts: z.array(contactInput).max(30).optional(),
  links: z.array(z.object({ id: z.string().optional(), type: z.string().min(1).max(40), label: z.string().trim().min(1).max(120), url: webUrl(2048), isPublic: z.boolean().optional(), sortOrder: z.number().int().min(0).optional() })).max(40).optional(),
  locations: z.array(z.object({ id: z.uuid().optional(), label: nullableText(120), address: z.string().trim().max(500), city: nullableText(120), state: nullableText(120), postalCode: nullableText(32), country: nullableText(120), mapsUrl: webUrl(2048).nullable().optional(), openingHours: openingHoursSchema.nullable().optional(), timezone: z.string().trim().min(1).max(80).optional(), isPrimary: z.boolean().optional(), isPublic: z.boolean().optional(), sortOrder: z.number().int().min(0).optional() })).max(20).optional(),
  actions: z.array(actionInput).max(40).optional(),
  sections: z.array(sectionInput).max(40).optional(),
}).superRefine((profile, context) => {
  const seen = new Set<string>()
  profile.actions?.forEach((action, index) => {
    const identity = action.actionId ?? action.key ?? action.type ?? ''
    if (seen.has(identity)) context.addIssue({ code: 'custom', path: ['actions', index], message: 'Each action can only be selected once.' })
    seen.add(identity)
  })
})

export const slugAvailabilitySchema = z.object({ slug: z.string().trim().min(3).max(100).regex(/^[a-zA-Z0-9 -]+$/), excludeProfileId: z.uuid().optional() })
export type ProfileWriteInput = z.infer<typeof profileWriteSchema>
