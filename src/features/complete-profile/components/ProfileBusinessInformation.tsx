import { ArrowOutwardRounded } from '@mui/icons-material'
import type { CompleteProfileResponse, ProfileSection } from '../types/completeProfile.types'
import { readText } from '../utils/profileSection.utils'
import { safeExternalUrl } from '../../../shared/utils/url.utils'

export function ProfileBusinessInformation({ section, profile }: { section: ProfileSection; profile: CompleteProfileResponse }) {
  const publicContacts = profile.contacts.filter((contact) => contact.isPublic)
  const website = safeExternalUrl(profile.profile.website)
  if (!publicContacts.length && !website) return null
  const title = section.title || 'Business information'
  return <section id={section.id} className="full-profile-section full-profile-section-contact" aria-labelledby={`${section.id}-title`}>
    <div className="full-profile-section-heading"><span className="full-profile-eyebrow">contact</span><h2 id={`${section.id}-title`}>{title}</h2>{readText(section.subtitle) && <p>{readText(section.subtitle)}</p>}</div>
    <div className="full-profile-contact-list">
      {publicContacts.map((contact) => <div key={contact.id}><span>{contact.label || contact.type}</span><strong>{contact.value}</strong></div>)}
      {website && <a href={website} target="_blank" rel="noreferrer"><span>Website</span><strong>{website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</strong><ArrowOutwardRounded/></a>}
    </div>
  </section>
}
