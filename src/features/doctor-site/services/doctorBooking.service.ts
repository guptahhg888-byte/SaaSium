import { apiRequest } from '../../../shared/services/apiClient'
import type { ProfileLocation } from '../../../shared/types/publicVCard.types'

export interface BookableService { id: string; title: string; description?: string; durationMinutes: number }
export interface AppointmentSlot { startsAt: string; endsAt: string }
export interface AvailabilityResponse { date: string; timezone: string; slots: AppointmentSlot[] }
export interface BookingInput {
  locationId: string; serviceId: string; startsAt: string; patientName: string; patientPhone: string; patientEmail?: string; note?: string
}
export interface AppointmentConfirmation {
  appointment: { id: string; startsAt: string; endsAt: string; status: 'confirmed' | 'cancelled' }
  timezone: string; service: { id: string; name: string }; location: { id: string; name: string | null; address: string }
}
export interface LocationClosure { id: string; locationId: string; startsAt: string; endsAt: string; reason: string | null }
export type DoctorLocation = ProfileLocation & {
  openingHours: { weekly?: Record<string, Array<{ start: string; end: string }>> } | null
  timezone: string
}

export function getAvailability(slug: string, locationId: string, serviceId: string, date: string) {
  const query = new URLSearchParams({ locationId, serviceId, date })
  return apiRequest<AvailabilityResponse>(`/public/profiles/${encodeURIComponent(slug)}/availability?${query}`)
}

export function submitAppointment(slug: string, input: BookingInput) {
  return apiRequest<AppointmentConfirmation>(`/public/profiles/${encodeURIComponent(slug)}/appointments`, { method: 'POST', body: JSON.stringify(input) })
}

export function getLocationClosures(profileId: string, locationId: string) {
  return apiRequest<LocationClosure[]>(`/profiles/${profileId}/locations/${locationId}/closures`)
}

export function addLocationClosure(profileId: string, locationId: string, input: { startsAtLocal: string; endsAtLocal: string; reason?: string }) {
  return apiRequest<LocationClosure>(`/profiles/${profileId}/locations/${locationId}/closures`, { method: 'POST', body: JSON.stringify(input) })
}

export function removeLocationClosure(profileId: string, locationId: string, closureId: string) {
  return apiRequest<{ id: string }>(`/profiles/${profileId}/locations/${locationId}/closures/${closureId}`, { method: 'DELETE' })
}
