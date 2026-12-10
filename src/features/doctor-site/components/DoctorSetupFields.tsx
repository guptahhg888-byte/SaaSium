import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Checkbox, FormControlLabel, IconButton, MenuItem, TextField } from '@mui/material'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import AddRounded from '@mui/icons-material/AddRounded'
import AddPhotoAlternateOutlined from '@mui/icons-material/AddPhotoAlternateOutlined'
import type { StoredProfileSection } from '../../../shared/types/publicVCard.types'
import { addLocationClosure, getLocationClosures, removeLocationClosure, type DoctorLocation } from '../services/doctorBooking.service'

const days = [
  ['monday', 'Monday'], ['tuesday', 'Tuesday'], ['wednesday', 'Wednesday'], ['thursday', 'Thursday'],
  ['friday', 'Friday'], ['saturday', 'Saturday'], ['sunday', 'Sunday'],
] as const
const emptyOpeningHours = () => ({ weekly: Object.fromEntries(days.map(([day]) => [day, ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].includes(day) ? [{ start: '09:00', end: '17:00' }] : []])) as Record<string, Array<{ start: string; end: string }>> })
const newId = () => globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const blankLocation = (): DoctorLocation => ({ id: '', label: '', address: '', city: '', state: '', postalCode: null, country: '', mapsUrl: null, isPrimary: false, timezone: 'Asia/Kolkata', openingHours: emptyOpeningHours() })
const specialtyIcons = ['visibility', 'lens', 'child', 'glasses', 'water', 'search']

function itemsFor(sections: StoredProfileSection[], sectionType: string): Record<string, unknown>[] {
  const items = sections.find((section) => section.sectionType === sectionType)?.content.items
  return Array.isArray(items) ? items.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null && !Array.isArray(item)) : []
}

function updateSection(sections: StoredProfileSection[], setSections: (sections: StoredProfileSection[]) => void, sectionType: string, content: Record<string, unknown>) {
  const found = sections.some((section) => section.sectionType === sectionType)
  if (found) setSections(sections.map((section) => section.sectionType === sectionType ? { ...section, content } : section))
  else setSections([...sections, { sectionType, title: null, subtitle: null, content, layout: 'grid', isVisible: true, sortOrder: sections.length }])
}

export function DoctorSetupFields({ sections, setSections, locations, setLocations, profileId, defaultLocation }: {
  sections: StoredProfileSection[]
  setSections: (sections: StoredProfileSection[]) => void
  locations: DoctorLocation[]
  setLocations: (locations: DoctorLocation[]) => void
  profileId?: string
  defaultLocation: Partial<DoctorLocation>
}) {
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [isProcessingHeroImage, setIsProcessingHeroImage] = useState(false)
  const [heroImageError, setHeroImageError] = useState('')
  useEffect(() => {
    if (sections.length) return
    setSections([
      { sectionType: 'about', title: 'About', subtitle: null, content: { paragraphs: [''] }, layout: 'split', isVisible: true, sortOrder: 0 },
      { sectionType: 'service_grid', title: 'Services', subtitle: null, content: { items: [] }, layout: 'grid', isVisible: true, sortOrder: 1 },
      { sectionType: 'specialties', title: 'Areas of expertise', subtitle: 'Focused clinical areas that shape every consultation.', content: { items: [] }, layout: 'grid', isVisible: true, sortOrder: 2 },
      { sectionType: 'qualifications', title: 'Professional training', subtitle: 'Qualifications and clinical training behind each consultation.', content: { items: [] }, layout: 'list', isVisible: true, sortOrder: 3 },
      { sectionType: 'locations', title: 'Visit a clinic branch', subtitle: null, content: { items: [] }, layout: 'grid', isVisible: true, sortOrder: 4 },
      { sectionType: 'contact', title: 'Get in touch', subtitle: null, content: { ctaTitle: 'Book your consultation', ctaDescription: 'Choose a time that suits you, or call the clinic and our team will help you find a slot.' }, layout: 'list', isVisible: true, sortOrder: 5 },
      { sectionType: 'faq', title: 'Frequently asked questions', subtitle: null, content: { items: [] }, layout: 'accordion', isVisible: true, sortOrder: 6 },
    ])
  }, [sections.length, setSections])
  useEffect(() => {
    if (sections.length && !sections.some((section) => section.sectionType === 'specialties')) {
      setSections([...sections, { sectionType: 'specialties', title: 'Areas of expertise', subtitle: 'Focused clinical areas that shape every consultation.', content: { items: [] }, layout: 'grid', isVisible: true, sortOrder: sections.length }])
    }
  }, [sections, setSections])
  useEffect(() => { if (!locations.length) setLocations([{ ...blankLocation(), ...defaultLocation, id: '' }]) }, [locations.length, setLocations, defaultLocation])

  const about = sections.find((section) => section.sectionType === 'about')
  const heroImage = typeof about?.content.heroImage === 'string' ? about.content.heroImage : ''
  const paragraphs = Array.isArray(about?.content.paragraphs) ? about.content.paragraphs.filter((item): item is string => typeof item === 'string') : []
  const services = itemsFor(sections, 'service_grid')
  const specialties = itemsFor(sections, 'specialties')
  const qualifications = itemsFor(sections, 'qualifications')
  const faqs = itemsFor(sections, 'faq')
  const updateSectionSettings = (sectionType: string, updates: Partial<StoredProfileSection>) => setSections(sections.map((section) => section.sectionType === sectionType ? { ...section, ...updates } : section))
  const changeItem = (sectionType: string, index: number, key: string, value: unknown) => {
    const items = itemsFor(sections, sectionType).map((item) => ({ ...item }))
    items[index] = { ...items[index], [key]: value }
    updateSection(sections, setSections, sectionType, { ...sections.find((section) => section.sectionType === sectionType)?.content, items })
  }
  const removeItem = (sectionType: string, index: number) => updateSection(sections, setSections, sectionType, { ...sections.find((section) => section.sectionType === sectionType)?.content, items: itemsFor(sections, sectionType).filter((_, itemIndex) => itemIndex !== index) })
  const addItem = (sectionType: string, value: Record<string, unknown>) => updateSection(sections, setSections, sectionType, { ...sections.find((section) => section.sectionType === sectionType)?.content, items: [...itemsFor(sections, sectionType), { id: newId(), ...value }] })
  const updateLocation = (index: number, updates: Partial<DoctorLocation>) => setLocations(locations.map((location, itemIndex) => itemIndex === index ? { ...location, ...updates } : location))
  const processHeroImage = async (file?: File) => {
    if (!file) return
    setHeroImageError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setHeroImageError('Choose a JPG, PNG, or WebP image.'); return }
    if (file.size > 12 * 1024 * 1024) { setHeroImageError('Choose an image smaller than 12 MB.'); return }
    setIsProcessingHeroImage(true)
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      const initialScale = Math.min(1, 1600 / bitmap.width, 1200 / bitmap.height)
      let scale = initialScale
      let quality = 0.84
      let dataUrl = ''
      for (let attempt = 0; attempt < 9; attempt += 1) {
        canvas.width = Math.max(1, Math.round(bitmap.width * scale))
        canvas.height = Math.max(1, Math.round(bitmap.height * scale))
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Image processing is unavailable in this browser.')
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
        dataUrl = canvas.toDataURL('image/jpeg', quality)
        if (dataUrl.length <= 850_000) break
        if (quality > 0.58) quality -= 0.08
        else scale *= 0.82
      }
      bitmap.close()
      if (!dataUrl || dataUrl.length > 850_000) throw new Error('This image could not be compressed enough. Choose a smaller image.')
      updateSection(sections, setSections, 'about', { ...about?.content, paragraphs, heroImage: dataUrl })
    } catch (error) {
      setHeroImageError(error instanceof Error ? error.message : 'Could not process this image.')
    } finally {
      setIsProcessingHeroImage(false)
      if (imageInputRef.current) imageInputRef.current.value = ''
    }
  }

  return <div className="doctor-setup-fields">
    <section className="doctor-setup-group">
      <div className="doctor-setup-heading"><span>01</span><div><strong>Hero image and about</strong><small>Add the main image and short introduction patients should see.</small></div></div>
      <div className="doctor-hero-image-upload">
        {heroImage && <img src={heroImage} alt="Doctor hero preview"/>}
        <div><strong>{heroImage ? 'Hero image selected' : 'No hero image selected'}</strong><small>JPG, PNG, or WebP. Images are optimized before saving.</small><div className="doctor-hero-upload-actions"><Button component="label" variant="outlined" startIcon={<AddPhotoAlternateOutlined/>} disabled={isProcessingHeroImage}>{isProcessingHeroImage ? 'Preparing image…' : heroImage ? 'Replace image' : 'Upload image'}<input ref={imageInputRef} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void processHeroImage(event.target.files?.[0])}/></Button>{heroImage && <Button color="inherit" onClick={() => updateSection(sections, setSections, 'about', { ...about?.content, paragraphs, heroImage: '' })}>Remove</Button>}</div>{heroImageError && <Alert severity="error">{heroImageError}</Alert>}</div>
      </div>
      <TextField fullWidth multiline minRows={3} label="About" value={paragraphs.join('\n\n')} onChange={(event) => updateSection(sections, setSections, 'about', { ...about?.content, paragraphs: event.target.value.split(/\n\s*\n/).filter(Boolean) })}/>
      <TextField fullWidth size="small" label="Care philosophy (optional)" value={typeof about?.content.philosophy === 'string' ? about.content.philosophy : ''} onChange={(event) => updateSection(sections, setSections, 'about', { ...about?.content, paragraphs, philosophy: event.target.value })}/>
    </section>

    <section className="doctor-setup-group">
      <div className="doctor-setup-heading"><span>02</span><div><strong>Services</strong><small>Add the services shown on the profile. Duration also enables live booking.</small></div></div>
      <SectionCopyFields section={sections.find((item) => item.sectionType === 'service_grid')} onChange={(updates) => updateSectionSettings('service_grid', updates)}/>
      {services.map((service, index) => <div className="doctor-setup-row doctor-service-row" key={String(service.id ?? index)}>
        <TextField size="small" label="Service name" value={String(service.title ?? '')} onChange={(event) => changeItem('service_grid', index, 'title', event.target.value)}/>
        <TextField size="small" type="number" label="Minutes" slotProps={{ htmlInput: { min: 5, max: 240 } }} value={Number(service.durationMinutes ?? 30)} onChange={(event) => changeItem('service_grid', index, 'durationMinutes', Number(event.target.value))}/>
        <TextField size="small" label="Description" value={String(service.description ?? '')} onChange={(event) => changeItem('service_grid', index, 'description', event.target.value)}/>
        <IconButton aria-label="Remove service" onClick={() => removeItem('service_grid', index)}><DeleteOutlineRounded/></IconButton>
      </div>)}
      <Button startIcon={<AddRounded/>} onClick={() => addItem('service_grid', { title: '', description: '', durationMinutes: 30 })}>Add service</Button>
    </section>

    <section className="doctor-setup-group">
      <div className="doctor-setup-heading"><span>03</span><div><strong>Specialties and expertise</strong><small>Highlight the clinical areas patients can come to you for.</small></div></div>
      <SectionCopyFields section={sections.find((item) => item.sectionType === 'specialties')} onChange={(updates) => updateSectionSettings('specialties', updates)}/>
      {specialties.map((item, index) => <div className="doctor-setup-row doctor-specialty-row" key={String(item.id ?? index)}>
        <TextField select size="small" label="Icon" value={String(item.icon ?? 'visibility')} onChange={(event) => changeItem('specialties', index, 'icon', event.target.value)}>{specialtyIcons.map((icon) => <MenuItem key={icon} value={icon}>{icon[0]!.toUpperCase() + icon.slice(1)}</MenuItem>)}</TextField>
        <TextField size="small" label="Area of expertise" value={String(item.title ?? '')} onChange={(event) => changeItem('specialties', index, 'title', event.target.value)}/>
        <TextField size="small" label="Description" value={String(item.description ?? '')} onChange={(event) => changeItem('specialties', index, 'description', event.target.value)}/>
        <IconButton aria-label="Remove specialty" onClick={() => removeItem('specialties', index)}><DeleteOutlineRounded/></IconButton>
      </div>)}
      <Button startIcon={<AddRounded/>} onClick={() => addItem('specialties', { icon: 'visibility', title: '', description: '' })}>Add specialty</Button>
    </section>

    <section className="doctor-setup-group">
      <div className="doctor-setup-heading"><span>04</span><div><strong>Qualifications</strong><small>Training and credentials to display.</small></div></div>
      <SectionCopyFields section={sections.find((item) => item.sectionType === 'qualifications')} onChange={(updates) => updateSectionSettings('qualifications', updates)}/>
      {qualifications.map((item, index) => <div className="doctor-setup-row" key={String(item.id ?? index)}>
        <TextField size="small" label="Qualification" value={String(item.title ?? '')} onChange={(event) => changeItem('qualifications', index, 'title', event.target.value)}/>
        <TextField size="small" label="Details (optional)" value={String(item.description ?? '')} onChange={(event) => changeItem('qualifications', index, 'description', event.target.value)}/>
        <IconButton aria-label="Remove qualification" onClick={() => removeItem('qualifications', index)}><DeleteOutlineRounded/></IconButton>
      </div>)}
      <Button startIcon={<AddRounded/>} onClick={() => addItem('qualifications', { title: '', description: '' })}>Add qualification</Button>
    </section>

    <section className="doctor-setup-group">
      <div className="doctor-setup-heading"><span>05</span><div><strong>Locations and availability</strong><small>Set branch hours and timezone for live appointment slots.</small></div></div>
      <SectionCopyFields section={sections.find((item) => item.sectionType === 'locations')} onChange={(updates) => updateSectionSettings('locations', updates)}/>
      {locations.map((location, locationIndex) => <LocationSetup key={location.id || `location-${locationIndex}`} location={location} index={locationIndex} profileId={profileId} update={updateLocation} remove={() => setLocations(locations.filter((_, itemIndex) => itemIndex !== locationIndex))}/>) }
      <Button startIcon={<AddRounded/>} onClick={() => setLocations([...locations, blankLocation()])}>Add clinic location</Button>
    </section>

    <section className="doctor-setup-group">
      <div className="doctor-setup-heading"><span>06</span><div><strong>Contact and page footer</strong><small>Customize the closing message. Contact details and actions use your profile settings.</small></div></div>
      <TextField fullWidth size="small" label="Footer heading" value={String(sections.find((section) => section.sectionType === 'contact')?.content.ctaTitle ?? '')} onChange={(event) => updateSection(sections, setSections, 'contact', { ...sections.find((section) => section.sectionType === 'contact')?.content, ctaTitle: event.target.value })}/>
      <TextField fullWidth multiline minRows={2} size="small" label="Footer message" value={String(sections.find((section) => section.sectionType === 'contact')?.content.ctaDescription ?? '')} onChange={(event) => updateSection(sections, setSections, 'contact', { ...sections.find((section) => section.sectionType === 'contact')?.content, ctaDescription: event.target.value })}/>
    </section>

    <section className="doctor-setup-group">
      <div className="doctor-setup-heading"><span>07</span><div><strong>Frequently asked questions</strong><small>Answer common questions before patients book.</small></div></div>
      <SectionCopyFields section={sections.find((item) => item.sectionType === 'faq')} onChange={(updates) => updateSectionSettings('faq', updates)}/>
      {faqs.map((item, index) => <div className="doctor-setup-row doctor-faq-row" key={String(item.id ?? index)}>
        <TextField size="small" label="Question" value={String(item.question ?? '')} onChange={(event) => changeItem('faq', index, 'question', event.target.value)}/>
        <TextField size="small" label="Answer" value={String(item.answer ?? '')} onChange={(event) => changeItem('faq', index, 'answer', event.target.value)}/>
        <IconButton aria-label="Remove question" onClick={() => removeItem('faq', index)}><DeleteOutlineRounded/></IconButton>
      </div>)}
      <Button startIcon={<AddRounded/>} onClick={() => addItem('faq', { question: '', answer: '' })}>Add question</Button>
    </section>
  </div>
}

function SectionCopyFields({ section, onChange }: { section?: StoredProfileSection; onChange: (updates: Partial<StoredProfileSection>) => void }) {
  if (!section) return null
  return <div className="doctor-section-copy-fields">
    <TextField size="small" label="Section heading" value={section.title ?? ''} onChange={(event) => onChange({ title: event.target.value })}/>
    <TextField size="small" label="Short introduction (optional)" value={section.subtitle ?? ''} onChange={(event) => onChange({ subtitle: event.target.value || null })}/>
    <FormControlLabel control={<Checkbox size="small" checked={section.isVisible} onChange={(event) => onChange({ isVisible: event.target.checked })}/>} label="Show this section on profile"/>
  </div>
}

function LocationSetup({ location, index, profileId, update, remove }: {
  location: DoctorLocation; index: number; profileId?: string; update: (index: number, updates: Partial<DoctorLocation>) => void; remove: () => void
}) {
  return <article className="doctor-location-setup">
    <header><strong>{location.label || `Clinic ${index + 1}`}</strong>{index > 0 && <IconButton aria-label="Remove location" onClick={remove}><DeleteOutlineRounded/></IconButton>}</header>
    <div className="doctor-location-fields">
      <TextField size="small" label="Branch name" value={location.label ?? ''} onChange={(event) => update(index, { label: event.target.value })}/>
      <TextField size="small" label="Address" value={location.address} onChange={(event) => update(index, { address: event.target.value })}/>
      <TextField size="small" label="City" value={location.city ?? ''} onChange={(event) => update(index, { city: event.target.value })}/>
      <TextField size="small" label="Country" value={location.country ?? ''} onChange={(event) => update(index, { country: event.target.value })}/>
      <TextField size="small" label="Maps URL" value={location.mapsUrl ?? ''} onChange={(event) => update(index, { mapsUrl: event.target.value })}/>
      <TextField size="small" label="Timezone (IANA)" value={location.timezone || 'Asia/Kolkata'} onChange={(event) => update(index, { timezone: event.target.value })} helperText="Example: Asia/Kolkata"/>
    </div>
    <div className="doctor-weekly-hours"><strong>Weekly hours</strong>{days.map(([day, label]) => {
      const range = location.openingHours?.weekly?.[day]?.[0]
      const open = Boolean(range)
      const weekly = location.openingHours?.weekly ?? emptyOpeningHours().weekly
      const setRange = (nextRange: { start: string; end: string } | null) => update(index, { openingHours: { weekly: { ...weekly, [day]: nextRange ? [nextRange] : [] } } })
      return <div key={day} className="doctor-day-row"><FormControlLabel control={<Checkbox size="small" checked={open} onChange={(event) => setRange(event.target.checked ? range ?? { start: '09:00', end: '17:00' } : null)}/>} label={label}/><TextField size="small" type="time" disabled={!open} value={range?.start ?? ''} onChange={(event) => setRange({ start: event.target.value, end: range?.end ?? '17:00' })}/><span>to</span><TextField size="small" type="time" disabled={!open} value={range?.end ?? ''} onChange={(event) => setRange({ start: range?.start ?? '09:00', end: event.target.value })}/></div>
    })}</div>
    {profileId && location.id && <ClosureManager profileId={profileId} location={location}/>}
    {(!profileId || !location.id) && <p className="doctor-closure-hint">Save your profile to add holiday or leave closures.</p>}
  </article>
}

function ClosureManager({ profileId, location }: { profileId: string; location: DoctorLocation }) {
  const client = useQueryClient()
  const queryKey = ['doctor-location-closures', profileId, location.id]
  const closures = useQuery({ queryKey, queryFn: () => getLocationClosures(profileId, location.id!), enabled: Boolean(location.id) })
  const [startsAtLocal, setStartsAtLocal] = useState('')
  const [endsAtLocal, setEndsAtLocal] = useState('')
  const [reason, setReason] = useState('')
  const add = useMutation({ mutationFn: () => addLocationClosure(profileId, location.id!, { startsAtLocal, endsAtLocal, reason }), onSuccess: () => { setStartsAtLocal(''); setEndsAtLocal(''); setReason(''); void client.invalidateQueries({ queryKey }) } })
  const remove = useMutation({ mutationFn: (id: string) => removeLocationClosure(profileId, location.id!, id), onSuccess: () => void client.invalidateQueries({ queryKey }) })
  return <div className="doctor-closures">
    <strong>Holiday and leave closures</strong>
    <div className="doctor-closure-form"><TextField size="small" type="datetime-local" label="From" slotProps={{ inputLabel: { shrink: true } }} value={startsAtLocal} onChange={(event) => setStartsAtLocal(event.target.value)}/><TextField size="small" type="datetime-local" label="Until" slotProps={{ inputLabel: { shrink: true } }} value={endsAtLocal} onChange={(event) => setEndsAtLocal(event.target.value)}/><TextField size="small" label="Reason (optional)" value={reason} onChange={(event) => setReason(event.target.value)}/><Button disabled={!startsAtLocal || !endsAtLocal || add.isPending} onClick={() => add.mutate()}>Block time</Button></div>
    {add.isError && <Alert severity="error">Could not add this closure. Check its date and time.</Alert>}
    {closures.data?.map((closure) => <div className="doctor-closure-item" key={closure.id}><span>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: location.timezone }).format(new Date(closure.startsAt))} – {new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone: location.timezone }).format(new Date(closure.endsAt))}{closure.reason ? ` · ${closure.reason}` : ''}</span><IconButton aria-label="Remove closure" onClick={() => remove.mutate(closure.id)}><DeleteOutlineRounded/></IconButton></div>)}
  </div>
}
