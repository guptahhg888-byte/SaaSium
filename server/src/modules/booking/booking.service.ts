import { and, eq, gt, lt, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../../db/client.js'
import { appointments, profileLocationClosures, profileLocations, profiles } from '../../db/schema.js'
import { AppError } from '../../shared/errors.js'
import { getPublicProfile } from '../profiles/profiles.service.js'
import type { appointmentInputSchema, availabilityQuerySchema, closureInputSchema } from './booking.schemas.js'

type AvailabilityInput = z.infer<typeof availabilityQuerySchema>
type AppointmentInput = z.infer<typeof appointmentInputSchema>
type ClosureInput = z.infer<typeof closureInputSchema>
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type LocalRange = { start: string; end: string }
type WeeklyHours = { weekly?: Record<string, LocalRange[]> }

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const hourFormatter = (timeZone: string) => new Intl.DateTimeFormat('en-CA', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

function getParts(date: Date, timeZone: string) {
  const parts = Object.fromEntries(hourFormatter(timeZone).formatToParts(date).map(({ type, value }) => [type, value]))
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second) }
}

function localDateTimeToUtc(localDateTime: string, timeZone: string): Date {
  const [date, time] = localDateTime.split('T')
  const [year, month, day] = date!.split('-').map(Number)
  const [hour, minute] = time!.split(':').map(Number)
  const target = Date.UTC(year!, month! - 1, day!, hour!, minute!)
  let candidate = target
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const local = getParts(new Date(candidate), timeZone)
    const represented = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second)
    const delta = target - represented
    if (!delta) break
    candidate += delta
  }
  const result = new Date(candidate)
  const actual = getParts(result, timeZone)
  if (actual.year !== year || actual.month !== month || actual.day !== day || actual.hour !== hour || actual.minute !== minute) {
    throw new AppError(400, 'INVALID_LOCAL_TIME', 'The selected local time does not exist in this location’s timezone.')
  }
  return result
}

function localDate(date: Date, timeZone: string): string {
  const parts = getParts(date, timeZone)
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number)
  return hours! * 60 + minutes!
}

function dateAfter(date: string): string {
  return new Date(new Date(`${date}T12:00:00.000Z`).getTime() + 86_400_000).toISOString().slice(0, 10)
}

function localWeekday(date: string): string {
  return weekdays[new Date(`${date}T12:00:00.000Z`).getUTCDay()]!
}

function readService(profile: NonNullable<Awaited<ReturnType<typeof getPublicProfile>>>, serviceId: string) {
  const pageConfig = 'pageConfig' in profile ? profile.pageConfig as { sections: Array<{ sectionType: string; content: Record<string, unknown> }> } : undefined
  const sections = pageConfig?.sections ?? []
  const serviceSection = sections.find((section) => section.sectionType === 'service_grid')
  const items = serviceSection?.content.items
  const service = Array.isArray(items) ? items.find((item) => typeof item === 'object' && item !== null && 'id' in item && item.id === serviceId) as Record<string, unknown> | undefined : undefined
  const title = service && (typeof service.title === 'string' ? service.title : typeof service.name === 'string' ? service.name : '')
  const duration = service?.durationMinutes
  if (!service || !title || typeof duration !== 'number' || !Number.isInteger(duration) || duration < 5 || duration > 240) {
    throw new AppError(404, 'BOOKABLE_SERVICE_NOT_FOUND', 'That appointment service is not available.')
  }
  return { id: serviceId, title, durationMinutes: duration }
}

async function loadPublicBookingContext(slug: string, locationId: string, serviceId: string) {
  const profile = await getPublicProfile(slug, true)
  if (!profile || profile.profile.templateKey !== 'doctor') throw new AppError(404, 'PROFILE_NOT_FOUND', 'This booking page is unavailable.')
  const location = profile.locations.find((item) => item.id === locationId)
  if (!location || !location.openingHours) throw new AppError(404, 'LOCATION_NOT_BOOKABLE', 'This clinic location is not available for booking.')
  const service = readService(profile, serviceId)
  let timezone: string
  try { new Intl.DateTimeFormat('en', { timeZone: location.timezone })
    timezone = location.timezone
  } catch { throw new AppError(500, 'INVALID_LOCATION_TIMEZONE', 'The clinic location has an invalid timezone setting.') }
  return { profile, location, service, timezone, hours: location.openingHours as WeeklyHours }
}

function validateDate(date: string, timeZone: string): void {
  const parsed = new Date(`${date}T12:00:00.000Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw new AppError(400, 'INVALID_DATE', 'Choose a valid appointment date.')
  if (date < localDate(new Date(), timeZone)) throw new AppError(400, 'INVALID_DATE', 'Choose a future appointment date.')
}

export async function listAvailableSlots(slug: string, input: AvailabilityInput) {
  const { profile, location, service, timezone, hours } = await loadPublicBookingContext(slug, input.locationId, input.serviceId)
  validateDate(input.date, timezone)
  const windows = hours.weekly?.[localWeekday(input.date)] ?? []
  if (!Array.isArray(windows) || !windows.length) return { date: input.date, timezone, slots: [] }
  const dayStart = localDateTimeToUtc(`${input.date}T00:00`, timezone)
  const dayEnd = localDateTimeToUtc(`${dateAfter(input.date)}T00:00`, timezone)
  const [closures, bookings] = await Promise.all([
    db.select({ startsAt: profileLocationClosures.startsAt, endsAt: profileLocationClosures.endsAt }).from(profileLocationClosures).where(and(eq(profileLocationClosures.locationId, location.id), lt(profileLocationClosures.startsAt, dayEnd), gt(profileLocationClosures.endsAt, dayStart))),
    db.select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt }).from(appointments).where(and(eq(appointments.locationId, location.id), eq(appointments.status, 'confirmed'), lt(appointments.startsAt, dayEnd), gt(appointments.endsAt, dayStart))),
  ])
  const slots: Array<{ startsAt: string; endsAt: string }> = []
  const seen = new Set<number>()
  const durationMs = service.durationMinutes * 60_000
  const now = Date.now()
  for (const window of windows) {
    if (!window || typeof window.start !== 'string' || typeof window.end !== 'string') continue
    const startMinute = timeToMinutes(window.start)
    const endMinute = timeToMinutes(window.end)
    for (let minute = startMinute; minute + service.durationMinutes <= endMinute; minute += service.durationMinutes) {
      const localStart = `${input.date}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
      const start = localDateTimeToUtc(localStart, timezone)
      const end = new Date(start.getTime() + durationMs)
      if (start.getTime() <= now || seen.has(start.getTime())) continue
      const isClosed = closures.some((closure) => closure.startsAt < end && closure.endsAt > start)
      const isBooked = bookings.some((booking) => booking.startsAt < end && booking.endsAt > start)
      if (isClosed || isBooked) continue
      seen.add(start.getTime())
      slots.push({ startsAt: start.toISOString(), endsAt: end.toISOString() })
    }
  }
  return { date: input.date, timezone, service: { id: service.id, name: service.title, durationMinutes: service.durationMinutes }, location: { id: location.id, name: location.label, address: location.address }, slots: slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt)), profileId: profile.profile.id }
}

export async function createAppointment(slug: string, input: AppointmentInput) {
  const startsAt = new Date(input.startsAt)
  const { profile, location, service, timezone } = await loadPublicBookingContext(slug, input.locationId, input.serviceId)
  const date = localDate(startsAt, timezone)
  const availability = await listAvailableSlots(slug, { locationId: input.locationId, serviceId: input.serviceId, date })
  const slot = availability.slots.find((item) => item.startsAt === startsAt.toISOString())
  if (!slot) throw new AppError(409, 'SLOT_UNAVAILABLE', 'That appointment time is no longer available. Choose another time.')

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${location.id}), 0)`)
    const [conflict] = await tx.select({ id: appointments.id }).from(appointments).where(and(eq(appointments.locationId, location.id), eq(appointments.status, 'confirmed'), lt(appointments.startsAt, new Date(slot.endsAt)), gt(appointments.endsAt, startsAt))).limit(1)
    if (conflict) throw new AppError(409, 'SLOT_UNAVAILABLE', 'That appointment time was just booked. Choose another time.')
    const [created] = await tx.insert(appointments).values({
      profileId: profile.profile.id, locationId: location.id, locationLabel: location.label,
      locationAddress: [location.address, location.city, location.state, location.country].filter(Boolean).join(', '),
      serviceId: service.id, serviceName: service.title, durationMinutes: service.durationMinutes,
      startsAt, endsAt: new Date(slot.endsAt), patientName: input.patientName, patientPhone: input.patientPhone,
      patientEmail: input.patientEmail || null, note: input.note || null,
    }).returning({ id: appointments.id, startsAt: appointments.startsAt, endsAt: appointments.endsAt, status: appointments.status })
    return { appointment: created, timezone, service: { id: service.id, name: service.title }, location: { id: location.id, name: location.label, address: location.address } }
  })
}

async function verifyOwnedLocation(userId: string, profileId: string, locationId: string) {
  const [location] = await db.select({ location: profileLocations }).from(profileLocations).innerJoin(profiles, eq(profileLocations.profileId, profiles.id)).where(and(eq(profileLocations.id, locationId), eq(profiles.id, profileId), eq(profiles.userId, userId))).limit(1)
  if (!location) throw new AppError(404, 'LOCATION_NOT_FOUND', 'Clinic location not found.')
  return location.location
}

export async function listClosures(userId: string, profileId: string, locationId: string) {
  await verifyOwnedLocation(userId, profileId, locationId)
  return db.select().from(profileLocationClosures).where(eq(profileLocationClosures.locationId, locationId)).orderBy(profileLocationClosures.startsAt)
}

export async function createClosure(userId: string, profileId: string, input: ClosureInput) {
  const location = await verifyOwnedLocation(userId, profileId, input.locationId)
  let startsAt: Date
  let endsAt: Date
  try {
    startsAt = localDateTimeToUtc(input.startsAtLocal, location.timezone)
    endsAt = localDateTimeToUtc(input.endsAtLocal, location.timezone)
  } catch (error) { if (error instanceof AppError) throw error; throw new AppError(400, 'INVALID_LOCATION_TIMEZONE', 'The clinic location has an invalid timezone setting.') }
  if (endsAt <= startsAt) throw new AppError(400, 'INVALID_CLOSURE_RANGE', 'Closure end must be after its start.')
  const [closure] = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${location.id}), 0)`)
    const [appointmentConflict] = await tx.select({ id: appointments.id }).from(appointments).where(and(eq(appointments.locationId, location.id), eq(appointments.status, 'confirmed'), lt(appointments.startsAt, endsAt), gt(appointments.endsAt, startsAt))).limit(1)
    if (appointmentConflict) throw new AppError(409, 'CLOSURE_CONFLICT', 'This closure overlaps a confirmed appointment.')
    return tx.insert(profileLocationClosures).values({ locationId: location.id, startsAt, endsAt, reason: input.reason || null }).returning()
  })
  return closure
}

export async function deleteClosure(userId: string, profileId: string, locationId: string, closureId: string) {
  await verifyOwnedLocation(userId, profileId, locationId)
  const [removed] = await db.delete(profileLocationClosures).where(and(eq(profileLocationClosures.id, closureId), eq(profileLocationClosures.locationId, locationId))).returning({ id: profileLocationClosures.id })
  if (!removed) throw new AppError(404, 'CLOSURE_NOT_FOUND', 'Availability closure not found.')
  return removed
}

export async function listAppointments(userId: string, profileId: string) {
  const [owned] = await db.select({ id: profiles.id }).from(profiles).where(and(eq(profiles.id, profileId), eq(profiles.userId, userId))).limit(1)
  if (!owned) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
  return db.select().from(appointments).where(eq(appointments.profileId, profileId)).orderBy(appointments.startsAt)
}
