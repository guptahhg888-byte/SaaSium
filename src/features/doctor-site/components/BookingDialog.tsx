import { useEffect, useState } from 'react'
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../../shared/services/apiClient'
import { getAvailability, submitAppointment, type AppointmentConfirmation, type BookableService } from '../services/doctorBooking.service'

const localDateInZone = (date: Date, timeZone: string) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function BookingDialog({ open, onClose, slug, services, locations, initialServiceId }: {
  open: boolean; onClose: () => void; slug: string; services: BookableService[]
  locations: Array<{ id: string; label: string | null; address: string; timezone?: string }>; initialServiceId?: string
}) {
  const [serviceId, setServiceId] = useState(initialServiceId ?? services[0]?.id ?? '')
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '')
  const timezone = locations.find((location) => location.id === locationId)?.timezone || 'Asia/Kolkata'
  const [date, setDate] = useState(localDateInZone(new Date(), timezone))
  const [selectedStart, setSelectedStart] = useState('')
  const [patientName, setPatientName] = useState('')
  const [patientPhone, setPatientPhone] = useState('')
  const [patientEmail, setPatientEmail] = useState('')
  const [note, setNote] = useState('')
  const [confirmation, setConfirmation] = useState<AppointmentConfirmation | null>(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const selectedService = services.find((service) => service.id === serviceId)
  const bookingSetupIncomplete = services.length === 0 || locations.length === 0
  const slots = useQuery({ queryKey: ['doctor-availability', slug, locationId, serviceId, date], queryFn: () => getAvailability(slug, locationId, serviceId, date), enabled: open && Boolean(locationId && serviceId && date), staleTime: 20_000 })

  useEffect(() => {
    if (!open) return
    setServiceId(initialServiceId ?? services[0]?.id ?? '')
    setLocationId(locations[0]?.id ?? '')
    setSelectedStart(''); setConfirmation(null); setError('')
  }, [open, initialServiceId, services, locations])
  useEffect(() => { setDate(localDateInZone(new Date(), timezone)); setSelectedStart('') }, [timezone])

  const submit = async () => {
    if (!selectedStart) { setError('Choose an available time.'); return }
    setSubmitting(true); setError('')
    try {
      const result = await submitAppointment(slug, { locationId, serviceId, startsAt: selectedStart, patientName, patientPhone, patientEmail, note })
      setConfirmation(result)
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Could not book this appointment. Choose another time and try again.')
      void slots.refetch()
    } finally { setSubmitting(false) }
  }

  const formatSlot = (value: string) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: timezone }).format(new Date(value))
  const minDate = localDateInZone(new Date(), timezone)
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="doctor-booking-title">
    <DialogTitle id="doctor-booking-title">{confirmation ? 'Appointment confirmed' : 'Book an appointment'}</DialogTitle>
    {confirmation ? <DialogContent dividers><Alert severity="success">Your appointment is confirmed for {new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short', timeZone: confirmation.timezone }).format(new Date(confirmation.appointment.startsAt))}.</Alert><p>{confirmation.service.name} · {confirmation.location.name || confirmation.location.address}</p><p>The clinic can reach you at {patientPhone}.</p></DialogContent> : bookingSetupIncomplete ? <DialogContent dividers><Alert severity="info">Online booking is being set up. Please call or message the clinic to arrange an appointment.</Alert></DialogContent> : <DialogContent dividers>
      <div className="doctor-booking-fields">
        <TextField select required label="Appointment type" value={serviceId} onChange={(event) => { setServiceId(event.target.value); setSelectedStart('') }}>{services.map((service) => <MenuItem key={service.id} value={service.id}>{service.title} · {service.durationMinutes} min</MenuItem>)}</TextField>
        <TextField select required label="Clinic location" value={locationId} onChange={(event) => { setLocationId(event.target.value); setSelectedStart('') }}>{locations.map((location) => <MenuItem key={location.id} value={location.id}>{location.label || location.address}</MenuItem>)}</TextField>
        <TextField required type="date" label="Date" slotProps={{ htmlInput: { min: minDate }, inputLabel: { shrink: true } }} value={date} onChange={(event) => { setDate(event.target.value); setSelectedStart('') }}/>
        <div className="doctor-slot-picker"><strong>Available times <small>{timezone}</small></strong>{slots.isLoading ? <CircularProgress size={22}/> : slots.isError ? <Alert severity="error">Available times could not be loaded. Try again.</Alert> : !slots.data?.slots.length ? <p>No appointment times are available on this date.</p> : <div>{slots.data.slots.map((slot) => <button type="button" key={slot.startsAt} aria-pressed={selectedStart === slot.startsAt} className={selectedStart === slot.startsAt ? 'selected' : ''} onClick={() => setSelectedStart(slot.startsAt)}>{formatSlot(slot.startsAt)}</button>)}</div>}</div>
        <TextField required label="Your name" autoComplete="name" value={patientName} onChange={(event) => setPatientName(event.target.value)}/>
        <TextField required label="Phone number" autoComplete="tel" value={patientPhone} onChange={(event) => setPatientPhone(event.target.value)}/>
        <TextField type="email" label="Email (optional)" autoComplete="email" value={patientEmail} onChange={(event) => setPatientEmail(event.target.value)}/>
        <TextField multiline minRows={2} label="Reason for visit (optional)" value={note} onChange={(event) => setNote(event.target.value)}/>
        {error && <Alert severity="error">{error}</Alert>}
        {selectedService && <p className="doctor-booking-duration">Appointment length: {selectedService.durationMinutes} minutes</p>}
      </div>
    </DialogContent>}
    <DialogActions><Button onClick={onClose}>{confirmation || bookingSetupIncomplete ? 'Done' : 'Cancel'}</Button>{!confirmation && !bookingSetupIncomplete && <Button variant="contained" disabled={submitting || !patientName.trim() || !patientPhone.trim() || !selectedStart} onClick={() => void submit()}>{submitting ? 'Booking…' : 'Confirm appointment'}</Button>}</DialogActions>
  </Dialog>
}
