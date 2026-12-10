import type { PublicVCardResponse, StoredProfileSection } from '../../../shared/types/publicVCard.types'

export type ProfileSection = StoredProfileSection & { id: string }

export type CompleteProfileResponse = Omit<PublicVCardResponse, 'pageConfig'> & {
  pageConfig: { templateKey: string; heroIntro?: string | null; sections: StoredProfileSection[] }
}
