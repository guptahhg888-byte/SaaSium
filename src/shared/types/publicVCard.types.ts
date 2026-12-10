export interface Profile {
  id: string; slug: string; entityType: 'person' | 'business'; category: string; displayName: string
  professionalTitle: string | null; organizationName: string | null; description: string | null
  experience: { value: number | null; label: string | null; isVisible: boolean }; avatar: string | null; logo: string | null
  website: string | null; fullProfileUrl: string | null; showCompleteProfile?: boolean; theme: string; status: 'published' | 'draft' | 'archived'
  businessType: string; themeColor: string
  businessTypeId?: string; businessTypeKey?: string; businessTypeLabel?: string; templateKey?: string
}
export interface ContactMethod {
  id: string; type: 'phone' | 'whatsapp' | 'email'; label: string | null; value: string
  isPrimary: boolean; isPublic: boolean; sortOrder: number
}
export interface ProfileLink {
  id: string; type: 'website' | 'linkedin' | 'instagram' | 'facebook' | 'youtube' | 'appointment' | 'booking' | 'menu' | 'catalogue' | 'other'
  label: string; url: string; isPublic: boolean
}
export type ActionPriority = 'primary' | 'secondary' | 'tertiary'
export interface ProfileAction {
  id: string; type: string; label: string; description: string | null; icon: string
  url: string | null; value: string | null; priority: ActionPriority
  placement: 'main' | 'secondary'; isVisible: boolean; sortOrder: number
  actionId?: string
}
export interface ProfileLocation {
  id: string; label: string | null; address: string; city: string | null; state: string | null
  postalCode?: string | null; country: string | null; mapsUrl: string | null; isPrimary: boolean
  openingHours?: { weekly?: Record<string, Array<{ start: string; end: string }>> } | null; timezone?: string
}
export interface StoredProfileSection {
  sectionType: string; title: string | null; subtitle: string | null; content: Record<string, unknown>
  layout: string; isVisible: boolean; sortOrder: number
}
export interface PublicVCardResponse {
  profile: Profile; contacts: ContactMethod[]; links: ProfileLink[]; locations: ProfileLocation[]
  actions: ProfileAction[]; qrCodeUrl: string | null; publicUrl: string
  pageConfig?: { templateKey: string; heroIntro: string | null; sections: StoredProfileSection[] }
}
