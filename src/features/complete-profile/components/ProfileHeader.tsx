import { Link } from 'react-router-dom'
import { Avatar } from '@mui/material'
import type { CompleteProfileResponse, ProfileSection } from '../types/completeProfile.types'
import { ProfileSectionNavigation } from './ProfileSectionNavigation'

const initials = (value: string) => value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

export function ProfileHeader({ profile, sections }: { profile: CompleteProfileResponse['profile']; sections: ProfileSection[] }) {
  const image = profile.logo || profile.avatar
  return <header className="full-profile-header">
    <Link className="full-profile-brand" to={`/v/${profile.slug}`} aria-label={`Back to ${profile.displayName} digital card`}>
      <Avatar className="full-profile-brand-avatar" src={image ?? undefined} alt="">{initials(profile.organizationName || profile.displayName)}</Avatar>
      <span>{profile.organizationName || profile.displayName}</span>
    </Link>
    <ProfileSectionNavigation sections={sections}/>
    <Link className="full-profile-back-link" to={`/v/${profile.slug}`}><span>←</span> Digital card</Link>
  </header>
}
