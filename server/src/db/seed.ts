import { db, pool } from './client.js'
import { actions, businessTypeActions, businessTypes } from './schema.js'
import { logger } from '../shared/logger.js'

const types = [
  { key: 'healthcare', label: 'Healthcare', entityType: 'person' as const, templateKey: 'doctor' },
  { key: 'legal', label: 'Legal Services', entityType: 'person' as const, templateKey: 'generic' },
  { key: 'food', label: 'Food and Beverage', entityType: 'business' as const, templateKey: 'generic' },
  { key: 'hospitality', label: 'Hospitality', entityType: 'business' as const, templateKey: 'generic' },
  { key: 'beauty', label: 'Beauty and Wellness', entityType: 'business' as const, templateKey: 'generic' },
  { key: 'real_estate', label: 'Real Estate', entityType: 'business' as const, templateKey: 'generic' },
  { key: 'consulting', label: 'Consulting', entityType: 'person' as const, templateKey: 'generic' },
  { key: 'retail', label: 'Retail', entityType: 'business' as const, templateKey: 'generic' },
  { key: 'other', label: 'Other', entityType: 'business' as const, templateKey: 'generic' },
]

const definitions = [
  ['call', 'Call', 'Let people call your primary number.', 'phone', 'phone', true, true],
  ['whatsapp', 'WhatsApp', 'Start a WhatsApp conversation.', 'whatsapp', 'phone', true, true],
  ['directions', 'Get directions', 'Open your location in a maps app.', 'directions', 'url', true, false],
  ['email', 'Email', 'Let people email your address.', 'email', 'email', true, false],
  ['website', 'Visit website', 'Send people to your website.', 'website', 'url', true, false],
  ['book_appointment', 'Book appointment', 'Let clients schedule an appointment.', 'calendar', 'internal', false, false],
  ['book_consultation', 'Book consultation', 'Let clients request a consultation.', 'calendar', 'url', false, false],
  ['reserve_table', 'Reserve a table', 'Accept table reservations online.', 'calendar', 'url', false, false],
  ['view_menu', 'View menu', 'Share your menu or service list.', 'menu', 'url', false, false],
  ['order_online', 'Order online', 'Link to your online ordering page.', 'shop', 'url', false, false],
  ['book_room', 'Book a room', 'Link to your room booking page.', 'hotel', 'url', false, false],
  ['view_rooms', 'Explore rooms', 'Show available rooms and amenities.', 'hotel', 'url', false, false],
  ['book_service', 'Book a service', 'Let clients book a service.', 'calendar', 'url', false, false],
  ['view_services', 'View services', 'Share services and pricing.', 'business', 'url', false, false],
  ['view_properties', 'View properties', 'Show properties currently available.', 'business', 'url', false, false],
  ['schedule_site_visit', 'Schedule a site visit', 'Let buyers arrange a property visit.', 'directions', 'url', false, false],
  ['download_portfolio', 'View portfolio', 'Share work samples or a portfolio.', 'business', 'url', false, false],
  ['shop_online', 'Shop online', 'Link to your online store.', 'shop', 'url', false, false],
  ['view_catalogue', 'View catalogue', 'Share your product catalogue.', 'menu', 'url', false, false],
  ['request_quote', 'Request a quote', 'Let customers request a quote.', 'email', 'url', false, false],
  ['custom_link', 'Custom link', 'Add another useful link to your card.', 'link', 'url', false, false],
] as const

const categorySpecific: Record<string, string[]> = {
  healthcare: ['book_appointment', 'request_quote', 'custom_link'],
  legal: ['book_consultation', 'request_quote', 'custom_link'],
  food: ['reserve_table', 'view_menu', 'order_online', 'request_quote', 'custom_link'],
  hospitality: ['book_room', 'view_rooms', 'request_quote', 'custom_link'],
  beauty: ['book_service', 'view_services', 'request_quote', 'custom_link'],
  real_estate: ['view_properties', 'schedule_site_visit', 'request_quote', 'custom_link'],
  consulting: ['book_consultation', 'download_portfolio', 'request_quote', 'custom_link'],
  retail: ['shop_online', 'view_catalogue', 'request_quote', 'custom_link'],
  other: ['request_quote', 'custom_link'],
}

async function seed() {
  await db.transaction(async (tx) => {
    const typeIds = new Map<string, string>()
    for (const [index, item] of types.entries()) {
      const [row] = await tx.insert(businessTypes).values({ ...item, sortOrder: index }).onConflictDoUpdate({ target: businessTypes.key, set: { label: item.label, entityType: item.entityType, templateKey: item.templateKey, isActive: true, sortOrder: index } }).returning({ id: businessTypes.id })
      if (row) typeIds.set(item.key, row.id)
    }
    const actionIds = new Map<string, string>()
    for (const [index, [key, label, description, iconKey, destinationKind, isCore, defaultEnabled]] of definitions.entries()) {
      const [row] = await tx.insert(actions).values({ key, label, description, iconKey, destinationKind, isCore, defaultEnabled, sortOrder: index, isActive: true, configSchema: {} }).onConflictDoUpdate({ target: actions.key, set: { label, description, iconKey, destinationKind, isCore, defaultEnabled, sortOrder: index, isActive: true } }).returning({ id: actions.id })
      if (row) actionIds.set(key, row.id)
    }
    for (const type of types) {
      const typeId = typeIds.get(type.key)
      if (!typeId) continue
      const keys = [...new Set(['call', 'whatsapp', 'directions', 'email', 'website', ...(categorySpecific[type.key] ?? [])])]
      for (const [index, key] of keys.entries()) {
        const actionId = actionIds.get(key)
        if (!actionId) continue
        const defaultEnabled = key === 'call' || key === 'whatsapp' || (type.key === 'healthcare' && key === 'book_appointment')
        await tx.insert(businessTypeActions).values({ businessTypeId: typeId, actionId, isEnabled: true, isDefault: defaultEnabled, isRequired: false, sortOrder: index }).onConflictDoUpdate({ target: [businessTypeActions.businessTypeId, businessTypeActions.actionId], set: { isEnabled: true, isDefault: defaultEnabled, sortOrder: index } })
      }
    }
  })
  logger.info({ businessTypes: types.length, actions: definitions.length }, 'Catalog seed complete')
}

try { await seed() } catch (error) { logger.error({ err: error }, 'Catalog seed failed'); process.exitCode = 1 } finally { await pool.end() }
