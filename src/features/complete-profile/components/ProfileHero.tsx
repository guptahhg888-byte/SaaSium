import { Avatar, Button } from '@mui/material'
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded'
import type { CompleteProfileResponse } from '../types/completeProfile.types'
import { resolveAction } from '../../public-vcard/constants/actionRegistry'

const initials = (value: string) => value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
const priority = { primary: 0, secondary: 1, tertiary: 2 }
const contactActionTypes = new Set(['call', 'whatsapp', 'email', 'directions', 'website', 'custom_link'])

export function ProfileHero({ profile }: { profile: CompleteProfileResponse }) {
  const { profile: identity } = profile
  const image = identity.entityType === 'business' ? identity.logo || identity.avatar : identity.avatar || identity.logo
  const primaryAction = [...profile.actions]
    .filter((action) => action.isVisible && !contactActionTypes.has(action.type))
    .map((action) => ({ action, target: resolveAction(action) }))
    .filter((item): item is { action: typeof item.action; target: NonNullable<typeof item.target> } => Boolean(item.target))
    .sort((left, right) => priority[left.action.priority] - priority[right.action.priority] || left.action.sortOrder - right.action.sortOrder)[0]

  return <section className="full-profile-hero" aria-labelledby="full-profile-title">
    <div className="full-profile-hero-copy">
      <span className="full-profile-eyebrow">{identity.category}</span>
      <h1 id="full-profile-title">{identity.displayName}</h1>
      {identity.professionalTitle && <p className="full-profile-title">{identity.professionalTitle}</p>}
      {identity.organizationName && identity.organizationName !== identity.displayName && <p className="full-profile-organization">{identity.organizationName}</p>}
      {profile.pageConfig.heroIntro && <p className="full-profile-intro">{profile.pageConfig.heroIntro}</p>}
      {primaryAction && <Button className="full-profile-primary-action" component="a" href={primaryAction.target.href} target={primaryAction.target.href.startsWith('tel:') || primaryAction.target.href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer" startIcon={primaryAction.target.icon} endIcon={<ArrowForwardRounded/>}>{primaryAction.action.label}</Button>}
    </div>
    <div className="full-profile-hero-media"><Avatar className="full-profile-hero-avatar" src={image ?? undefined} alt={`${identity.displayName} profile`} variant="rounded">{initials(identity.displayName)}</Avatar><span className="full-profile-image-caption">{identity.organizationName || identity.displayName}</span></div>
  </section>
}
