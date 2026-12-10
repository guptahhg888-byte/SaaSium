import type { CompleteProfileResponse, ProfileSection } from '../types/completeProfile.types'
import type { StoredProfileSection } from '../../../shared/types/publicVCard.types'

export const supportedSectionTypes = new Set([
  'about', 'service_grid', 'product_catalog', 'featured_menu', 'rooms', 'property_listing',
  'practice_areas', 'specialties', 'team', 'qualifications', 'case_studies', 'gallery',
  'testimonials', 'business_hours', 'locations', 'amenities', 'expertise', 'contact', 'faq',
])

export function readText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function readRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null && !Array.isArray(item))
}

function containsContent(value: unknown): boolean {
  if (typeof value === 'string') return Boolean(value.trim())
  if (Array.isArray(value)) return value.some(containsContent)
  if (typeof value === 'object' && value !== null) return Object.values(value).some(containsContent)
  return false
}

export function sectionHasContent(section: StoredProfileSection, profile: CompleteProfileResponse): boolean {
  if (section.sectionType === 'locations') return profile.locations.length > 0 || readRecords(section.content.items).length > 0
  if (section.sectionType === 'contact') return profile.contacts.some((contact) => contact.isPublic) || Boolean(profile.profile.website)
  return Object.values(section.content).some(containsContent)
}

export function navigationLabel(section: ProfileSection): string {
  return section.title || section.sectionType.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function getRenderableSections(profile: CompleteProfileResponse): ProfileSection[] {
  return [...profile.pageConfig.sections]
    .filter((section) => section.isVisible && sectionHasContent(section, profile))
    .map((section, index) => ({ ...section, id: `${section.sectionType}-${section.sortOrder}-${index}` }))
    .filter((section) => {
      if (supportedSectionTypes.has(section.sectionType)) return true
      if (import.meta.env.DEV) console.warn(`Skipping unsupported complete-profile section: ${section.sectionType}`)
      return false
    })
    .sort((left, right) => left.sortOrder - right.sortOrder)
}
