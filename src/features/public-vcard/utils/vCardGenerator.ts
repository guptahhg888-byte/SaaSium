import type { PublicVCardResponse } from '../../../shared/types/publicVCard.types'

function escapeVCard(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

export function createVCard(data: Pick<PublicVCardResponse, 'profile' | 'contacts' | 'links' | 'locations'>): string {
  const { profile, contacts, links, locations } = data
  const publicContacts = contacts.filter((contact) => contact.isPublic)
  const phones = publicContacts.filter((contact) => contact.type === 'phone' || contact.type === 'whatsapp')
  const emails = publicContacts.filter((contact) => contact.type === 'email')
  const website = profile.website ?? links.find((link) => link.type === 'website' && link.isPublic)?.url
  const location = locations.find((item) => item.isPrimary) ?? locations[0]
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeVCard(profile.displayName)}`]
  if (profile.entityType === 'person') {
    const parts = profile.displayName.trim().split(/\s+/)
    lines.push(`N:${escapeVCard(parts.slice(1).join(' '))};${escapeVCard(parts[0] ?? '')};;;`)
  }
  if (profile.organizationName) lines.push(`ORG:${escapeVCard(profile.organizationName)}`)
  if (profile.professionalTitle) lines.push(`TITLE:${escapeVCard(profile.professionalTitle)}`)
  phones.forEach(({ value }) => lines.push(`TEL;TYPE=WORK,VOICE:${escapeVCard(value)}`))
  emails.forEach(({ value }) => lines.push(`EMAIL;TYPE=INTERNET,WORK:${escapeVCard(value)}`))
  if (website) lines.push(`URL:${escapeVCard(website)}`)
  if (location) lines.push(`ADR;TYPE=WORK:;;${escapeVCard(location.address)};${escapeVCard(location.city ?? '')};${escapeVCard(location.state ?? '')};;${escapeVCard(location.country ?? '')}`)
  lines.push('END:VCARD')
  return lines.join('\r\n')
}
