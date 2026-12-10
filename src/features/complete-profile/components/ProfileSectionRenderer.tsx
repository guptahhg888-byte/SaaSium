import type { ComponentType, ReactNode } from 'react'
import { ArrowOutwardRounded, LocationOnOutlined } from '@mui/icons-material'
import type { CompleteProfileResponse, ProfileSection } from '../types/completeProfile.types'
import { navigationLabel, readRecords, readText } from '../utils/profileSection.utils'
import { safeExternalUrl } from '../../../shared/utils/url.utils'
import { ProfileBusinessInformation } from './ProfileBusinessInformation'

interface SectionProps { section: ProfileSection; profile: CompleteProfileResponse }
type SectionComponent = ComponentType<SectionProps>

function SectionFrame({ section, children }: { section: ProfileSection; children: ReactNode }) {
  return <section id={section.id} className={`full-profile-section full-profile-section-${section.sectionType}`} aria-labelledby={`${section.id}-title`}>
    <div className="full-profile-section-heading"><span className="full-profile-eyebrow">{section.sectionType.replace(/_/g, ' ')}</span><h2 id={`${section.id}-title`}>{navigationLabel(section)}</h2>{section.subtitle && <p>{section.subtitle}</p>}</div>
    {children}
  </section>
}

function AboutSection({ section }: SectionProps) {
  const paragraphs = Array.isArray(section.content.paragraphs) ? section.content.paragraphs.map(readText).filter((item): item is string => Boolean(item)) : []
  const text = readText(section.content.description)
  if (!paragraphs.length && !text) return null
  return <SectionFrame section={section}><div className="full-profile-about">{paragraphs.length ? paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>) : <p>{text}</p>}</div></SectionFrame>
}

function StructuredSection({ section }: SectionProps) {
  const items = readRecords(section.content.items)
  if (!items.length) return null
  return <SectionFrame section={section}><div className="full-profile-card-grid">{items.map((item, index) => {
    const title = readText(item.title) ?? readText(item.name) ?? readText(item.label)
    const description = readText(item.description) ?? readText(item.detail)
    const imageUrl = safeExternalUrl(readText(item.imageUrl))
    const category = readText(item.category)
    if (!title && !description && !imageUrl) return null
    return <article className="full-profile-content-card" key={`${section.id}-${index}`}>
      {imageUrl && <img src={imageUrl} alt={readText(item.alt) ?? title ?? ''} loading="lazy" onError={(event) => { event.currentTarget.hidden = true }}/>}
      {category && <span className="full-profile-card-label">{category}</span>}
      {title && <h3>{title}</h3>}{description && <p>{description}</p>}
    </article>
  })}</div></SectionFrame>
}

function GallerySection({ section }: SectionProps) {
  const items = readRecords(section.content.items)
  if (!items.length) return null
  return <SectionFrame section={section}><div className="full-profile-gallery">{items.map((item, index) => {
    const imageUrl = safeExternalUrl(readText(item.imageUrl))
    if (!imageUrl) return null
    const alt = readText(item.alt) ?? readText(item.title) ?? `Gallery image ${index + 1}`
    return <figure key={`${section.id}-${index}`}><img src={imageUrl} alt={alt} loading="lazy" onError={(event) => { event.currentTarget.closest('figure')?.remove() }}/>{readText(item.caption) && <figcaption>{readText(item.caption)}</figcaption>}</figure>
  })}</div></SectionFrame>
}

function TestimonialsSection({ section }: SectionProps) {
  const items = readRecords(section.content.items)
  if (!items.length) return null
  return <SectionFrame section={section}><div className="full-profile-testimonials">{items.map((item, index) => {
    const quote = readText(item.quote) ?? readText(item.description)
    if (!quote) return null
    return <figure key={`${section.id}-${index}`}><blockquote>{quote}</blockquote><figcaption>{readText(item.author) ?? 'Client'}</figcaption></figure>
  })}</div></SectionFrame>
}

function BusinessHoursSection({ section }: SectionProps) {
  const items = readRecords(section.content.items)
  if (!items.length) return null
  return <SectionFrame section={section}><dl className="full-profile-hours">{items.map((item, index) => {
    const day = readText(item.day) ?? readText(item.title)
    const hours = readText(item.hours) ?? readText(item.description)
    if (!day || !hours) return null
    return <div key={`${section.id}-${index}`}><dt>{day}</dt><dd>{hours}</dd></div>
  })}</dl></SectionFrame>
}

function LocationsSection({ section, profile }: SectionProps) {
  const locations = profile.locations.filter((location) => location.address || location.city || location.mapsUrl)
  const configured = readRecords(section.content.items)
  if (!locations.length && !configured.length) return null
  return <SectionFrame section={section}><div className="full-profile-locations">
    {locations.map((location) => {
      const address = [location.address, location.city, location.state, location.country].filter(Boolean).join(', ')
      const mapUrl = safeExternalUrl(location.mapsUrl)
      return <article key={location.id}><span className="full-profile-info-icon"><LocationOnOutlined/></span><div><h3>{location.label || 'Location'}</h3><p>{address}</p>{mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer">Open map <ArrowOutwardRounded/></a>}</div></article>
    })}
    {configured.map((item, index) => <article key={`${section.id}-${index}`}><span className="full-profile-info-icon"><LocationOnOutlined/></span><div><h3>{readText(item.title) ?? 'Location'}</h3><p>{readText(item.address) ?? readText(item.description)}</p></div></article>)}
  </div></SectionFrame>
}

const sectionRegistry: Record<string, SectionComponent> = {
  about: AboutSection,
  service_grid: StructuredSection,
  product_catalog: StructuredSection,
  featured_menu: StructuredSection,
  rooms: StructuredSection,
  property_listing: StructuredSection,
  practice_areas: StructuredSection,
  specialties: StructuredSection,
  team: StructuredSection,
  qualifications: StructuredSection,
  case_studies: StructuredSection,
  gallery: GallerySection,
  testimonials: TestimonialsSection,
  business_hours: BusinessHoursSection,
  locations: LocationsSection,
  amenities: StructuredSection,
  expertise: StructuredSection,
  contact: ProfileBusinessInformation,
  faq: StructuredSection,
}

export function ProfileSectionRenderer({ sections, profile }: { sections: ProfileSection[]; profile: CompleteProfileResponse }) {
  return <>{sections.map((section) => {
    const Section = sectionRegistry[section.sectionType]
    return Section ? <Section key={section.id} section={section} profile={profile}/> : null
  })}</>
}
