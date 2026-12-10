import type { PublicVCardResponse, StoredProfileSection } from '../../shared/types/publicVCard.types'
import { apiRequest } from '../../shared/services/apiClient'
import { getActionLabel } from './actions/actionCatalog.service'
import type { DoctorLocation } from '../doctor-site/services/doctorBooking.service'

export interface OnboardingValues {
  fullName: string; email: string; password: string; entityType: 'person' | 'business'; category: string; businessTypeId: string; businessTypeLabel: string; templateKey: string
  displayName: string; professionalTitle: string; organizationName: string; description: string; experience: string
  phone: string; whatsapp: string; usePhoneForWhatsapp: boolean; businessEmail: string; website: string
  address: string; city: string; state: string; country: string; mapsUrl: string; slug: string
  theme: string; enabledActions: string[]; actionUrls: Record<string, string>; showCompleteProfile: boolean
  payoutAccountHolderName: string; payoutAccountNumber: string; payoutIfsc: string
  doctorSections: StoredProfileSection[]; doctorLocations: DoctorLocation[]
}

export interface BusinessTypeOption { id: string; key: string; label: string; description: string | null; entityType: 'person' | 'business'; templateKey: string; parentId: string | null; sortOrder: number; walletAccess: boolean; cmsAccess: boolean }
export interface ProfileSummary { id: string; displayName: string; status: 'draft' | 'published' | 'archived'; slug: string | null; businessTypeId: string; entityType: 'person' | 'business'; updatedAt: string; walletAccess: boolean; cmsAccess: boolean; templateKey: string; ownerId?: string; ownerName?: string; ownerEmail?: string }
type OnboardingValuesInput = Partial<Omit<OnboardingValues, 'actionUrls'>> & { actionUrls?: Record<string, string | undefined> }

export const initialValues: OnboardingValues = {
  fullName: '', email: '', password: '', entityType: 'person', category: '', businessTypeId: '', businessTypeLabel: '', templateKey: 'generic', displayName: '',
  professionalTitle: '', organizationName: '', description: '', experience: '', phone: '', whatsapp: '', usePhoneForWhatsapp: true,
  businessEmail: '', website: '', address: '', city: '', state: '', country: '', mapsUrl: '', slug: '', theme: 'sage', enabledActions: [], actionUrls: {}, showCompleteProfile: false, payoutAccountHolderName: '', payoutAccountNumber: '', payoutIfsc: '', doctorSections: [], doctorLocations: [],
}

export async function getBusinessTypes(entityType: 'person' | 'business') {
  const query = new URLSearchParams({ entityType })
  return apiRequest<BusinessTypeOption[]>(`/business-types?${query}`)
}

export function slugify(value: string) { return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }

export async function isSlugAvailable(slug: string, excludeProfileId?: string) {
  const query = new URLSearchParams({ slug, ...(excludeProfileId ? { excludeProfileId } : {}) })
  return apiRequest<{ slug: string; available: boolean }>(`/profiles/slug-availability?${query}`)
}

export function normalizeOnboardingValues(values: OnboardingValuesInput): OnboardingValues {
  const actionUrls = Object.fromEntries(Object.entries(values.actionUrls ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  return { ...initialValues, ...values, enabledActions: values.enabledActions ?? [], actionUrls }
}

function mapsDestination(values: OnboardingValues) {
  if (values.mapsUrl.trim()) return normalizeWebUrl(values.mapsUrl)
  const address = [values.address, values.city, values.state, values.country].filter(Boolean).join(', ')
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : ''
}

function normalizeWebUrl(value: string) {
  const trimmed = value.trim()
  return trimmed && !/^https?:\/\//i.test(trimmed) ? `https://${trimmed}` : trimmed
}

export function buildProfilePayload(input: Partial<OnboardingValues>) {
  const values = normalizeOnboardingValues(input)
  const phone = values.phone.trim()
  const whatsapp = (values.usePhoneForWhatsapp ? phone : values.whatsapp).trim()
  const actions = values.enabledActions.map((key, sortOrder) => ({
    key,
    destinationUrl: key === 'directions' ? mapsDestination(values) || null : key === 'website' ? normalizeWebUrl(values.website) || null : normalizeWebUrl(values.actionUrls[key] ?? '') || null,
    value: key === 'call' ? phone || null : key === 'whatsapp' ? whatsapp || null : key === 'email' ? values.businessEmail || null : null,
    isVisible: true,
    placement: sortOrder < 2 ? 'main' as const : 'secondary' as const,
    priority: sortOrder < 2 ? 'primary' as const : 'secondary' as const,
    sortOrder,
  }))
  const address = values.address.trim()
  const hasLocation = Boolean(address || values.city || values.state || values.country || values.mapsUrl)
  return {
    entityType: values.entityType,
    businessTypeId: values.businessTypeId,
    businessTypeKey: values.category,
    displayName: values.displayName.trim(),
    professionalTitle: values.professionalTitle || null,
    organizationName: values.organizationName || null,
    description: values.description || null,
    experience: values.experience ? Number(values.experience) : null,
    theme: values.theme,
    showCompleteProfile: values.showCompleteProfile,
    slug: values.slug || values.displayName,
    contacts: [
      ...(phone ? [{ type: 'phone' as const, label: 'Phone', value: phone, isPrimary: true, isPublic: true, sortOrder: 0 }] : []),
      ...(whatsapp ? [{ type: 'whatsapp' as const, label: 'WhatsApp', value: whatsapp, isPrimary: true, isPublic: true, sortOrder: 1 }] : []),
      ...(values.businessEmail ? [{ type: 'email' as const, label: 'Email', value: values.businessEmail, isPrimary: true, isPublic: true, sortOrder: 2 }] : []),
    ],
    links: values.website ? [{ type: 'website', label: 'Website', url: normalizeWebUrl(values.website), isPublic: true, sortOrder: 0 }] : [],
    locations: values.templateKey === 'doctor' && values.doctorLocations.length
      ? values.doctorLocations.map((location, index) => ({
        ...(location.id ? { id: location.id } : {}), label: location.label || null,
        address: index === 0 && address ? address : location.address, city: index === 0 && values.city ? values.city : location.city || null,
        state: index === 0 && values.state ? values.state : location.state || null, postalCode: location.postalCode || null, country: index === 0 && values.country ? values.country : location.country || null,
        mapsUrl: normalizeWebUrl(index === 0 && values.mapsUrl ? values.mapsUrl : location.mapsUrl || '') || null,
        openingHours: location.openingHours, timezone: location.timezone || 'Asia/Kolkata', isPrimary: index === 0, isPublic: true, sortOrder: index,
      }))
      : hasLocation ? [{ label: null, address, city: values.city || null, state: values.state || null, country: values.country || null, mapsUrl: normalizeWebUrl(values.mapsUrl) || null, isPrimary: true, isPublic: true, sortOrder: 0 }] : [],
    ...(values.templateKey === 'doctor' ? { sections: values.doctorSections } : {}),
    actions,
  }
}

export async function saveProfileDraft(values: Partial<OnboardingValues>, profileId?: string): Promise<PublicVCardResponse> {
  const payload = buildProfilePayload(values)
  return apiRequest<PublicVCardResponse>(profileId ? `/profiles/${profileId}` : '/profiles', { method: profileId ? 'PATCH' : 'POST', body: JSON.stringify(payload) })
}

export async function publishProfile(profileId: string): Promise<PublicVCardResponse> {
  return apiRequest<PublicVCardResponse>(`/profiles/${profileId}/publish`, { method: 'POST', body: JSON.stringify({}) })
}

export function listProfiles() { return apiRequest<ProfileSummary[]>('/profiles') }
export function listAllProfiles() { return apiRequest<ProfileSummary[]>('/profiles/admin/all') }
export function getOwnedProfile(profileId: string) { return apiRequest<PublicVCardResponse>(`/profiles/${profileId}`) }

export function valuesFromProfile(profile: PublicVCardResponse): OnboardingValues {
  const phone = profile.contacts.find((item) => item.type === 'phone')?.value ?? ''
  const whatsapp = profile.contacts.find((item) => item.type === 'whatsapp')?.value ?? phone
  const email = profile.contacts.find((item) => item.type === 'email')?.value ?? ''
  const website = profile.links.find((item) => item.type === 'website')?.url ?? ''
  const location = profile.locations[0]
  const actionUrls = Object.fromEntries(profile.actions.filter((action) => action.url).map((action) => [action.type, action.url ?? '']))
  return normalizeOnboardingValues({
    entityType: profile.profile.entityType, category: profile.profile.businessTypeKey ?? profile.profile.businessType,
    businessTypeId: profile.profile.businessTypeId ?? '', businessTypeLabel: profile.profile.businessTypeLabel ?? profile.profile.category, templateKey: profile.profile.templateKey ?? 'generic',
    displayName: profile.profile.displayName, professionalTitle: profile.profile.professionalTitle ?? '', organizationName: profile.profile.organizationName ?? '',
    description: profile.profile.description ?? '', experience: profile.profile.experience.value?.toString() ?? '', phone, whatsapp,
    usePhoneForWhatsapp: !whatsapp || whatsapp === phone, businessEmail: email, website, address: location?.address ?? '', city: location?.city ?? '',
    state: location?.state ?? '', country: location?.country ?? '', mapsUrl: location?.mapsUrl ?? '', slug: profile.profile.slug, theme: profile.profile.theme,
    enabledActions: profile.actions.map((action) => action.type), actionUrls, showCompleteProfile: Boolean(profile.profile.showCompleteProfile),
    doctorSections: profile.pageConfig?.sections ?? [],
    doctorLocations: profile.locations.map((location) => ({ ...location, timezone: location.timezone ?? 'Asia/Kolkata', openingHours: location.openingHours ?? null })),
  })
}

export function createPublicProfile(input: Partial<OnboardingValues>): PublicVCardResponse {
  const values = normalizeOnboardingValues(input)
  const phone = values.phone || ''
  const whatsapp = values.usePhoneForWhatsapp ? phone : values.whatsapp
  const contacts = [
    ...(phone ? [{ id: 'preview-phone', type: 'phone' as const, label: 'Phone', value: phone, isPrimary: true, isPublic: true, sortOrder: 0 }] : []),
    ...(whatsapp ? [{ id: 'preview-whatsapp', type: 'whatsapp' as const, label: 'WhatsApp', value: whatsapp, isPrimary: true, isPublic: true, sortOrder: 1 }] : []),
    ...(values.businessEmail ? [{ id: 'preview-email', type: 'email' as const, label: 'Email', value: values.businessEmail, isPrimary: true, isPublic: true, sortOrder: 2 }] : []),
  ]
  const actions = values.enabledActions.map((type, index) => ({
    id: `preview-action-${index}`, type, label: getActionLabel(type), description: null, icon: type,
    url: type === 'directions' ? mapsDestination(values) || null : type === 'website' ? values.website || null : values.actionUrls[type] || null,
    value: type === 'call' ? phone : type === 'whatsapp' ? whatsapp : type === 'email' ? values.businessEmail : null,
    priority: index < 2 ? 'primary' as const : 'secondary' as const, placement: index < 2 ? 'main' as const : 'secondary' as const, isVisible: true, sortOrder: index,
  }))
  const label = values.businessTypeLabel || values.category || 'Professional'
  const profile = {
    id: 'preview-profile', slug: values.slug || 'your-digital-card', entityType: values.entityType, category: label,
    businessType: values.category, businessTypeId: values.businessTypeId, businessTypeKey: values.category, businessTypeLabel: label,
    displayName: values.displayName || 'Your name or business', professionalTitle: values.professionalTitle || null, organizationName: values.organizationName || null,
    description: values.description || null, experience: { value: Number(values.experience) || null, label: values.experience ? `${values.experience}+ years experience` : null, isVisible: Boolean(values.experience) },
    avatar: null, logo: null, website: values.website || null, fullProfileUrl: null, showCompleteProfile: values.showCompleteProfile,
    theme: values.theme, themeColor: values.theme === 'midnight' ? '#24344D' : '#174D3F', status: 'draft' as const,
  }
  return {
    profile, contacts, links: values.website ? [{ id: 'preview-website', type: 'website', label: 'Website', url: values.website, isPublic: true }] : [],
    locations: [], actions, qrCodeUrl: null, publicUrl: `${window.location.origin}/v/${profile.slug}`,
  }
}
