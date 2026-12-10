import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Typography } from '@mui/material'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, apiRequest } from '../../../shared/services/apiClient'
import { createPublicProfile, getOwnedProfile, initialValues, isSlugAvailable, listProfiles, normalizeOnboardingValues, publishProfile, saveProfileDraft, valuesFromProfile, type OnboardingValues } from '../onboarding.service'
import { onboardingSchema } from '../onboarding.schema'
import { ActionsThemeStep, ContactInfoStep, PreviewStep, ProfileTypeStep, ProfessionalInfoStep } from '../components/OnboardingSteps'
import { ProfileLivePreview } from '../components/ProfileLivePreview'
import '../onboarding.css'

const titles = ['What best describes you?', 'Tell us about your work', 'How can people connect?', 'Choose your actions', 'Your card is almost ready']
const descriptions = ['Choose a profile type and category to get started.', 'Add the information people should see on your card.', 'Add the contact details you want to share.', 'Choose useful actions and a visual style.', 'Review your card, then publish.']
const stepNames = ['Profile type', 'Your details', 'Contact', 'Actions & style', 'Preview']

export function OnboardingPage() {
  const navigate = useNavigate()
  const { profileId: routeProfileId } = useParams()
  const isEditing = Boolean(routeProfileId)
  const queryClient = useQueryClient()
  const [step, setStep] = useState(0)
  const [profileId, setProfileId] = useState<string>()
  const [slugMessage, setSlugMessage] = useState('')
  const [pageError, setPageError] = useState('')
  const [saving, setSaving] = useState(false)
  const [ready, setReady] = useState(false)
  const form = useForm<OnboardingValues>({ resolver: zodResolver(onboardingSchema), defaultValues: initialValues, mode: 'onTouched' })
  const { register, setValue, getValues, trigger, reset, control, formState: { errors } } = form
  const values = normalizeOnboardingValues(useWatch({ control }) as Partial<OnboardingValues>)

  useEffect(() => {
    let active = true
    void apiRequest<{ user: { id: string } }>('/auth/me').then(async () => {
      const profiles = await listProfiles()
      const target = routeProfileId ? profiles.find((item) => item.id === routeProfileId) : profiles.find((item) => item.status === 'draft')
      if (routeProfileId && !target) { if (active) navigate('/dashboard', { replace: true }); return }
      if (target) {
        const profile = await getOwnedProfile(target.id)
        if (active) { setProfileId(target.id); reset(valuesFromProfile(profile)) }
      }
      if (active) setReady(true)
    }).catch(() => { if (active) navigate('/login', { replace: true }) })
    return () => { active = false }
  }, [navigate, reset, routeProfileId])

  const previewValues = { ...initialValues, ...values, displayName: values.displayName || 'Your name or business', slug: values.slug || 'your-digital-card', phone: values.phone || '+1 555 010 1000', enabledActions: values.enabledActions ?? [], actionUrls: values.actionUrls ?? {} }
  const preview = createPublicProfile(previewValues)
  const checkSlug = async () => {
    try {
      const result = await isSlugAvailable(values.slug, profileId)
      setSlugMessage(result.available ? 'This URL is available.' : 'That URL is unavailable. Try another.')
    } catch { setSlugMessage('Could not check this URL. Try again.') }
  }
  const persistDraft = async (draftValues = getValues()) => {
    if (!draftValues.displayName.trim() || !draftValues.businessTypeId) return false
    setSaving(true); setPageError('')
    try {
      const result = await saveProfileDraft(normalizeOnboardingValues(draftValues), profileId)
      setProfileId(result.profile.id)
      setValue('slug', result.profile.slug, { shouldDirty: false })
      if (result.pageConfig?.sections) setValue('doctorSections', result.pageConfig.sections, { shouldDirty: false })
      if (result.profile.templateKey === 'doctor') setValue('doctorLocations', result.locations.map((location) => ({ ...location, timezone: location.timezone ?? 'Asia/Kolkata', openingHours: location.openingHours ?? null })), { shouldDirty: false })
      return true
    } catch (error) {
      setPageError(error instanceof ApiError ? error.message : 'Could not save your draft. Try again.')
      return false
    } finally { setSaving(false) }
  }
  const next = async () => {
    const fields = step === 0 ? ['businessTypeId'] as const : step === 1 ? ['displayName', 'slug'] as const : step === 2 ? ['phone'] as const : []
    if (fields.length && !(await trigger([...fields]))) return
    if (!values.businessTypeId) { setPageError('Choose a profile type to continue.'); return }
    if (values.displayName.trim() && !(await persistDraft(getValues()))) return
    setStep((current) => Math.min(4, current + 1))
  }
  const publish = async () => {
    if (!(await trigger(['businessTypeId', 'displayName', 'phone', 'slug']))) return
    if (!values.businessTypeId) { setPageError('Choose a profile type before publishing.'); return }
    setSaving(true); setPageError('')
    try {
      const draft = await saveProfileDraft(normalizeOnboardingValues(getValues() as OnboardingValues), profileId)
      setProfileId(draft.profile.id)
      const published = await publishProfile(draft.profile.id)
      queryClient.setQueryData(['public-vcard', published.profile.slug], published)
      navigate(`/onboarding/success/${published.profile.id}`)
    } catch (error) {
      setPageError(error instanceof ApiError ? error.message : 'Could not publish your profile. Try again.')
    } finally { setSaving(false) }
  }
  const saveChanges = async () => {
    if (await persistDraft(getValues())) navigate('/dashboard')
  }
  const savePayoutDetails = async () => {
    const current = normalizeOnboardingValues(getValues())
    if (!current.enabledActions.includes('book_appointment')) throw new Error('Select Book Appointment before adding payout details.')
    const draft = await saveProfileDraft(current, profileId)
    const savedProfileId = draft.profile.id
    setProfileId(savedProfileId)
    await apiRequest('/wallet/payout-account', { method: 'POST', body: JSON.stringify({ profileId: savedProfileId, accountType: 'bank', accountHolderName: current.payoutAccountHolderName, accountNumber: current.payoutAccountNumber.replaceAll(' ', ''), ifsc: current.payoutIfsc.trim().toUpperCase() }) })
  }
  const props = { values, register, setValue, errors, onCheckSlug: () => void checkSlug(), slugMessage }
  if (!ready) return <main className="onboarding-shell"><div className="step-heading"><Typography>Loading your saved profile…</Typography></div></main>
  return <main className="onboarding-shell">
    <header className="onboarding-header">
      <a className="brand" href="/"><span className="brand-mark">S</span>saasium</a>
      <span className="header-caption">{isEditing ? 'Update your profile content' : 'Set up your digital card'} <span>·</span> {isEditing ? 'Changes update your profile' : 'Takes about 3 minutes'}</span>
      {isEditing ? <Button component={Link} to="/dashboard" className="header-save">Back to workspace</Button> : <button className="header-save" type="button" disabled={saving} onClick={() => void persistDraft()}>{saving ? 'Saving…' : 'Save draft'}</button>}
    </header>
    <div className="onboarding-layout">
      <section className="wizard">
        <div className="wizard-topline"><span className="step-count">STEP {step + 1} <i>OF 5</i></span><span className="wizard-secure">Your details stay in your control</span></div>
        <nav className="wizard-progress" aria-label="Onboarding progress">
          <div className="progress-track" aria-hidden="true"><i style={{ width: `${(step + 1) * 20}%` }}/></div>
          {stepNames.map((label, index) => <button type="button" key={label} aria-current={step === index ? 'step' : undefined} className={`${step === index ? 'active' : ''} ${step > index ? 'complete' : ''}`} onClick={() => index < step && setStep(index)} disabled={index >= step}>
            <span className="step-dot">{step > index ? '✓' : index + 1}</span><span className="step-label">{label}</span>
          </button>)}
        </nav>
        <form onSubmit={(event) => { event.preventDefault(); void next() }}>
          <div className="step-heading"><span className="step-kicker">{stepNames[step]}</span><Typography variant="h4">{titles[step]}</Typography><Typography className="wizard-intro">{descriptions[step]}</Typography></div>
          {step === 0 && <ProfileTypeStep {...props}/>} {step === 1 && <ProfessionalInfoStep {...props}/>} {step === 2 && <ContactInfoStep {...props}/>} {step === 3 && <ActionsThemeStep {...props} profileId={profileId} onSavePayoutDetails={savePayoutDetails}/>} {step === 4 && <PreviewStep {...props}/>}
          {pageError && <Alert severity="error">{pageError}</Alert>}
          {Object.keys(errors).length > 0 && <Alert severity="error">Please complete the required fields before continuing.</Alert>}
          <div className="wizard-actions">{step > 0 && <Button type="button" className="back-button" onClick={()=>setStep(step-1)}>← <span>Back</span></Button>}<span className="actions-spacer"/>{step < 4 ? <><span className="step-hint">{saving ? 'Saving your progress…' : step === 0 ? 'You can change this later' : 'Your progress is saved to your account'}</span><Button type="submit" className="continue-button" variant="contained" disabled={saving}>Continue <span aria-hidden="true">→</span></Button></> : isEditing ? <Button type="button" className="continue-button" variant="contained" disabled={saving} onClick={() => void saveChanges()}>{saving ? 'Saving…' : 'Save changes'}</Button> : <><Button type="button" disabled={saving} onClick={()=>void persistDraft()}>{saving ? 'Saving…' : 'Save draft'}</Button><Button type="button" className="continue-button" variant="contained" disabled={saving} onClick={()=>void publish()}>{saving ? 'Publishing…' : 'Publish digital card'} <span aria-hidden="true">→</span></Button></>}</div>
        </form>
      </section>
      <ProfileLivePreview profile={preview}/>
    </div>
  </main>
}
