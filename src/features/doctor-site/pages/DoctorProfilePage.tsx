import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Avatar, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import { Link } from 'react-router-dom'
import ShareRounded from '@mui/icons-material/ShareRounded'
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded'
import LocationOnOutlined from '@mui/icons-material/LocationOnOutlined'
import NorthEastRounded from '@mui/icons-material/NorthEastRounded'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import LensOutlined from '@mui/icons-material/LensOutlined'
import ChildCareRounded from '@mui/icons-material/ChildCareRounded'
import RemoveRedEyeRounded from '@mui/icons-material/RemoveRedEyeRounded'
import WaterDropOutlined from '@mui/icons-material/WaterDropOutlined'
import SearchRounded from '@mui/icons-material/SearchRounded'
import LinkedInRounded from '@mui/icons-material/LinkedIn'
import InstagramIcon from '@mui/icons-material/Instagram'
import FacebookRounded from '@mui/icons-material/FacebookRounded'
import YouTube from '@mui/icons-material/YouTube'
import CallRoundedIcon from '@mui/icons-material/CallRounded'
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded'
import NearMeRoundedIcon from '@mui/icons-material/NearMeRounded'
import { getActionIcon, resolveAction } from '../../public-vcard/constants/actionRegistry'
import type { CompleteProfileResponse, ProfileSection } from '../../complete-profile/types/completeProfile.types'
import { getRenderableSections, readRecords, readText } from '../../complete-profile/utils/profileSection.utils'
import { createVCard } from '../../public-vcard/utils/vCardGenerator'
import { safeExternalUrl } from '../../../shared/utils/url.utils'
import { BookingDialog } from '../components/BookingDialog'
import { type BookableService } from '../services/doctorBooking.service'
import './doctor-profile.css'

const initials = (value: string) => value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
const specialtyIconMap = { visibility: VisibilityOutlined, lens: LensOutlined, child: ChildCareRounded, glasses: RemoveRedEyeRounded, water: WaterDropOutlined, search: SearchRounded }
const weekDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

function openingHoursLabel(location: CompleteProfileResponse['locations'][number]) {
  const weekly = location.openingHours?.weekly
  if (!weekly) return ''
  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const result: string[] = []
  let index = 0
  while (index < weekDays.length) {
    const ranges = weekly[weekDays[index]!] ?? []
    if (!ranges.length) { index += 1; continue }
    let end = index
    while (end + 1 < weekDays.length && JSON.stringify(weekly[weekDays[end + 1]!] ?? []) === JSON.stringify(ranges)) end += 1
    const days = index === end ? dayLabels[index] : `${dayLabels[index]}–${dayLabels[end]}`
    const times = ranges.map((range) => `${range.start}–${range.end}`).join(', ')
    result.push(`${days} ${times}`)
    index = end + 1
  }
  return result.join(' · ')
}

function sectionItems(section: ProfileSection) { return readRecords(section.content.items) }
function getServices(sections: ProfileSection[]): BookableService[] {
  const section = sections.find((item) => item.sectionType === 'service_grid')
  return section ? readRecords(section.content.items).flatMap((item) => {
    const title = readText(item.title) ?? readText(item.name)
    const id = readText(item.id)
    const durationMinutes = Number(item.durationMinutes)
    if (!title || !id || !Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 240) return []
    return [{ id, title, description: readText(item.description) ?? '', durationMinutes }]
  }) : []
}

export function DoctorProfilePage({ profile }: { profile: CompleteProfileResponse }) {
  const sections = useMemo(() => getRenderableSections(profile), [profile])
  const services = useMemo(() => getServices(sections), [sections])
  const locations = useMemo(() => profile.locations.filter((location) => location.address || location.city), [profile.locations])
  const actions = useMemo(() => profile.actions.filter((action) => action.isVisible).sort((left, right) => left.sortOrder - right.sortOrder), [profile.actions])
  const bookingAction = actions.find((action) => action.type === 'book_appointment')
  const identity = profile.profile
  const [bookingOpen, setBookingOpen] = useState(false)
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const [initialService, setInitialService] = useState<string | undefined>()
  const [detailService, setDetailService] = useState<BookableService | null>(null)
  const [copied, setCopied] = useState(false)
  const savedHeroImage = profile.pageConfig.sections.find((section) => section.sectionType === 'about')?.content.heroImage
  const photo = typeof savedHeroImage === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/i.test(savedHeroImage) ? savedHeroImage : identity.avatar || identity.logo
  const serviceRows = useMemo(() => sections.find((section) => section.sectionType === 'service_grid'), [sections])
  const contactSection = profile.pageConfig.sections.find((section) => section.sectionType === 'contact')
  const footerTitle = readText(contactSection?.content.ctaTitle) ?? 'Book your consultation'
  const footerDescription = readText(contactSection?.content.ctaDescription) ?? 'Choose a time that suits you, or call the clinic and our team will help you find a slot.'
  const socialLinks = profile.links.filter((link) => link.isPublic && ['linkedin', 'instagram', 'facebook', 'youtube'].includes(link.type))
  const footerSocialActions = actions.filter((action) => action.type === 'whatsapp')
  const heroActions = actions.filter((action) => action.type !== 'whatsapp' && !['linkedin', 'instagram', 'facebook', 'youtube'].includes(action.type))

  const openBooking = (serviceId?: string) => { setInitialService(serviceId); setDetailService(null); setBookingOpen(true) }
  const share = async () => {
    const url = window.location.href
    if (navigator.share) await navigator.share({ title: identity.displayName, url }).catch(() => undefined)
    else { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }
  }
  const saveContact = () => {
    const blob = new Blob([createVCard(profile)], { type: 'text/vcard;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const anchor = document.createElement('a'); anchor.href = href; anchor.download = `${identity.displayName.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'doctor'}.vcf`; anchor.click(); URL.revokeObjectURL(href)
  }

  return <main className="doctor-page" style={{ '--doctor-accent': identity.themeColor } as CSSProperties}>
    <div className="doctor-topbar"><Link to={`/v/${identity.slug}`}>← Back to digital visiting card</Link><div><Button size="small" onClick={saveContact} startIcon={<ContentCopyRounded/>}>Save contact</Button><Button size="small" onClick={() => void share()} startIcon={<ShareRounded/>}>{copied ? 'Link copied' : 'Share profile'}</Button></div></div>
    <header className="doctor-header">
      <Link className="doctor-brand" to={`/v/${identity.slug}`}><Avatar src={identity.logo ?? undefined}>{initials(identity.organizationName || identity.displayName)}</Avatar><span><strong>{identity.organizationName || identity.displayName}</strong><small>{identity.category}</small></span></Link>
      <nav aria-label="Doctor profile sections">{sections.map((section) => <a key={section.id} href={`#${section.id}`}>{section.title || section.sectionType.replace(/_/g, ' ')}</a>)}</nav>
      {bookingAction && <Button variant="contained" onClick={() => openBooking()} startIcon={getActionIcon(bookingAction.icon)}>{bookingAction.label}</Button>}
    </header>

    <section className="doctor-hero">
      <div className="doctor-hero-copy">
        <span className="doctor-kicker">{identity.category}</span>
        <h1>{identity.displayName}</h1>
        {identity.professionalTitle && <h2>{identity.professionalTitle}</h2>}
        {identity.organizationName && <p className="doctor-clinic-line">{identity.organizationName}{identity.experience.label ? ` · ${identity.experience.label}` : ''}</p>}
        {identity.description && <p className="doctor-intro">{identity.description}</p>}
        <div className="doctor-hero-actions">
          {heroActions.map((action, index) => {
            return <ProfileActionButton key={action.id} action={action} primary={index === 0} onBook={() => openBooking()}/>
          })}
        </div>
        {locations[0] && <div className="doctor-location-teaser"><Avatar src={photo ?? undefined}>{initials(identity.displayName)}</Avatar><div><strong>{locations[0].label || identity.displayName}</strong><span>{[locations[0].city, locations[0].state].filter(Boolean).join(', ')}{locations.length > 1 ? ` · ${locations.length} clinic locations` : ''}</span></div></div>}
      </div>
      <div className="doctor-hero-image"><Avatar src={photo ?? undefined} variant="rounded">{initials(identity.displayName)}</Avatar></div>
    </section>

    <div className="doctor-content">
      {sections.map((section) => <DoctorSection key={section.id} section={section} profile={profile} services={services} locations={locations} selectedLocationId={selectedLocationId} onSelectLocation={setSelectedLocationId} onBook={openBooking} onService={setDetailService}/>) }
      <footer className="doctor-footer">
        <div className="doctor-footer-top"><div className="doctor-footer-intro"><span>{footerTitle}</span><strong>{identity.displayName}</strong><p>{footerDescription}</p></div><div className="doctor-footer-social" aria-label="Social media links">
          {footerSocialActions.map((action) => { const target = resolveAction(action); return target ? <a key={action.id} href={target.href} target="_blank" rel="noreferrer" aria-label={action.label} title={action.label}>{getActionIcon(action.icon)}</a> : null })}
          {socialLinks.map((link) => { const href = safeExternalUrl(link.url); const Icon = link.type === 'linkedin' ? LinkedInRounded : link.type === 'instagram' ? InstagramIcon : link.type === 'facebook' ? FacebookRounded : YouTube; return href ? <a key={link.id} href={href} target="_blank" rel="noreferrer" aria-label={link.label} title={link.label}><Icon/></a> : null })}
        </div></div>
        <div className="doctor-footer-details">
          {profile.contacts.filter((contact) => contact.isPublic).map((contact) => {
            const href = contact.type === 'email' ? `mailto:${contact.value}` : contact.type === 'whatsapp' ? `https://wa.me/${contact.value.replace(/\D/g, '')}` : `tel:${contact.value.replace(/[^+\d]/g, '')}`
            return <a key={contact.id} href={href}><span>{contact.label || contact.type}</span><strong>{contact.value}</strong></a>
          })}
          {locations[0] && <div><span>Clinic address</span><strong>{[locations[0].address, locations[0].city, locations[0].state, locations[0].postalCode, locations[0].country].filter(Boolean).join(', ')}</strong></div>}
          {profile.links.filter((item) => item.isPublic && item.type === 'website').map((item) => <a key={item.id} href={safeExternalUrl(item.url) ?? undefined} target="_blank" rel="noreferrer"><span>Website</span><strong>{item.label}</strong></a>)}
        </div>
      </footer>
    </div>

    {bookingAction && <BookingDialog open={bookingOpen} onClose={() => setBookingOpen(false)} slug={identity.slug} services={services} locations={locations} initialServiceId={initialService}/>}
    <Dialog open={Boolean(detailService)} onClose={() => setDetailService(null)} fullWidth maxWidth="sm">
      <DialogTitle>{detailService?.title}</DialogTitle><DialogContent dividers><p>{detailService?.description || 'Appointment with the clinic.'}</p><p>{detailService?.durationMinutes} minutes</p></DialogContent>
      <DialogActions><Button onClick={() => setDetailService(null)}>Close</Button>{bookingAction && <Button variant="contained" onClick={() => detailService && openBooking(detailService.id)}>Book this service</Button>}</DialogActions>
    </Dialog>
    {serviceRows && !services.length && <span className="doctor-hidden-note" aria-hidden="true">Services need a valid duration to enable booking.</span>}
  </main>
}

function DoctorSection({ section, profile, services, locations, selectedLocationId, onSelectLocation, onBook, onService }: {
  section: ProfileSection; profile: CompleteProfileResponse; services: BookableService[]; locations: CompleteProfileResponse['locations']; selectedLocationId: string | null; onSelectLocation: (id: string) => void; onBook: (serviceId?: string) => void; onService: (service: BookableService) => void
}) {
  const kind = section.sectionType
  const items = sectionItems(section)
  if (kind === 'contact') return <section id={section.id} className="doctor-section doctor-contact-section"><div><span className="doctor-kicker">CONTACT</span><h2>{section.title || 'Get in touch'}</h2></div><div className="doctor-contact-list">{profile.contacts.filter((contact) => contact.isPublic).map((contact) => <div key={contact.id}><span>{contact.label || contact.type}</span><strong>{contact.value}</strong></div>)}{profile.profile.website && <a href={safeExternalUrl(profile.profile.website) ?? undefined} target="_blank" rel="noreferrer">Visit website <NorthEastRounded/></a>}</div></section>
  if (kind === 'about') {
    const paragraphs = Array.isArray(section.content.paragraphs) ? section.content.paragraphs.map(readText).filter((text): text is string => Boolean(text)) : []
    const aboutText = paragraphs.length ? paragraphs : [readText(section.content.description)].filter((text): text is string => Boolean(text))
    const philosophy = readText(section.content.philosophy)
    return <section id={section.id} className="doctor-section doctor-about-section"><div className="doctor-about-image"><Avatar src={profile.profile.avatar ?? undefined} variant="rounded">{initials(profile.profile.displayName)}</Avatar></div><div><span className="doctor-kicker">ABOUT</span><h2>{section.title || 'Thoughtful care, explained clearly'}</h2>{aboutText.map((text, index) => <p key={index}>{text}</p>)}{philosophy && <blockquote>{philosophy}</blockquote>}</div></section>
  }
  if (kind === 'service_grid') return <section id={section.id} className="doctor-section doctor-services-section"><div className="doctor-section-heading"><span className="doctor-kicker">SERVICES</span><h2>{section.title || 'Consultations and services'}</h2>{section.subtitle && <p>{section.subtitle}</p>}</div><div className="doctor-service-grid">{items.map((item, index) => {
    const service = services.find((candidate) => candidate.id === item.id)
    return <article key={String(item.id ?? index)}><div><h3>{readText(item.title) ?? 'Appointment'}</h3>{typeof item.durationMinutes === 'number' && <span>{item.durationMinutes} min</span>}</div><p>{readText(item.description)}</p><button type="button" onClick={() => service && onService(service)}>Learn more →</button>{service && <button className="doctor-service-book" type="button" onClick={() => onBook(service.id)}>Book</button>}</article>
  })}</div></section>
  if (kind === 'specialties') return <section id={section.id} className="doctor-section doctor-specialties-section"><div className="doctor-section-heading"><span className="doctor-kicker">SPECIALTIES</span><h2>{section.title || 'Areas of expertise'}</h2>{section.subtitle && <p>{section.subtitle}</p>}</div><div className="doctor-specialty-grid">{items.map((item, index) => { const Icon = specialtyIconMap[(readText(item.icon) ?? 'visibility') as keyof typeof specialtyIconMap] ?? VisibilityOutlined; return <article key={String(item.id ?? index)}><span><Icon/></span><h3>{readText(item.title) ?? readText(item.name)}</h3><p>{readText(item.description)}</p></article> })}</div></section>
  if (kind === 'locations') {
    const selectedLocation = locations.find((location) => location.id === selectedLocationId) ?? locations.find((location) => location.isPrimary) ?? locations[0]
    const phone = profile.contacts.find((contact) => contact.type === 'phone' && contact.isPublic)
    const address = selectedLocation ? [selectedLocation.address, selectedLocation.city, selectedLocation.state, selectedLocation.postalCode, selectedLocation.country].filter(Boolean).join(', ') : ''
    const directionsUrl = selectedLocation ? safeExternalUrl(selectedLocation.mapsUrl ?? '') ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : ''
    return <section id={section.id} className="doctor-section doctor-locations-section">
      <div className="doctor-section-heading"><span className="doctor-kicker">LOCATIONS</span><h2>{section.title || 'Visit a clinic branch'}</h2>{section.subtitle && <p>{section.subtitle}</p>}</div>
      <div className="doctor-location-explorer">
        <div className="doctor-location-list" role="tablist" aria-label="Clinic branches">
          {locations.map((location) => <button type="button" role="tab" aria-selected={selectedLocation?.id === location.id} className={selectedLocation?.id === location.id ? 'active' : ''} key={location.id} onClick={() => onSelectLocation(location.id)}>
            <strong>{location.label || profile.profile.organizationName || 'Clinic'}</strong><span>{[location.city, location.state, location.postalCode].filter(Boolean).join(' ')}</span>
          </button>)}
        </div>
        {selectedLocation && <article className="doctor-location-detail" role="tabpanel">
          <h3>{selectedLocation.label || profile.profile.organizationName || 'Clinic'}</h3>
          <p><LocationOnOutlined/>{address}</p>
          {phone && <a className="doctor-location-info" href={`tel:${phone.value.replace(/[^+\d]/g, '')}`}><CallRoundedIcon/>{phone.value}</a>}
          {openingHoursLabel(selectedLocation) && <p className="doctor-location-hours"><ScheduleRoundedIcon/><span>{openingHoursLabel(selectedLocation)}</span></p>}
          <div className="doctor-location-actions">
            {directionsUrl && <Button component="a" href={directionsUrl} target="_blank" rel="noreferrer" variant="contained" startIcon={<NearMeRoundedIcon/>}>Get directions</Button>}
            {phone && <Button component="a" href={`tel:${phone.value.replace(/[^+\d]/g, '')}`} variant="outlined" startIcon={<CallRoundedIcon/>}>Call branch</Button>}
          </div>
          <a className="doctor-map-preview" href={directionsUrl || undefined} target="_blank" rel="noreferrer" aria-label="Open clinic location in maps"><span><LocationOnOutlined/>Map preview</span></a>
        </article>}
      </div>
    </section>
  }
  if (kind === 'faq') return <section id={section.id} className="doctor-section doctor-faq-section"><div><span className="doctor-kicker">FAQ</span><h2>{section.title || 'Frequently asked questions'}</h2>{section.subtitle && <p>{section.subtitle}</p>}</div><div className="doctor-faq-list">{items.map((item, index) => <details key={String(item.id ?? index)}><summary>{readText(item.question) ?? readText(item.title)}</summary><p>{readText(item.answer) ?? readText(item.description)}</p></details>)}</div></section>
  if (kind === 'qualifications') return <section id={section.id} className="doctor-section doctor-qualifications-section"><div className="doctor-section-heading"><span className="doctor-kicker">QUALIFICATIONS</span><h2>{section.title || 'Professional training'}</h2>{section.subtitle && <p>{section.subtitle}</p>}</div><div>{items.map((item, index) => <article key={String(item.id ?? index)}><span>✦</span><div><strong>{readText(item.title) ?? readText(item.name)}</strong><p>{readText(item.description) ?? readText(item.detail)}</p></div></article>)}</div></section>
  return null
}

function ProfileActionButton({ action, primary, onBook }: { action: CompleteProfileResponse['actions'][number]; primary: boolean; onBook: () => void }) {
  if (action.type === 'book_appointment') return <Button variant={primary ? 'contained' : 'outlined'} onClick={onBook} startIcon={getActionIcon(action.icon)}>{action.label}</Button>
  const target = resolveAction(action)
  return <Button variant={primary ? 'contained' : 'outlined'} component={target ? 'a' : 'button'} href={target?.href} target={target && !target.href.startsWith('tel:') && !target.href.startsWith('mailto:') ? '_blank' : undefined} rel={target ? 'noreferrer' : undefined} disabled={!target} startIcon={target?.icon ?? getActionIcon(action.icon)}>{action.label}</Button>
}
