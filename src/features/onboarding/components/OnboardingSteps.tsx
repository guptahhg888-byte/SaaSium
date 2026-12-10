import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, TextField } from '@mui/material'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import type { FieldErrors, UseFormRegister, UseFormSetValue } from 'react-hook-form'
import { getBusinessTypes, slugify, type OnboardingValues } from '../onboarding.service'
import { getActionCatalog, type ActionCatalogItem } from '../actions/actionCatalog.service'
import { getActionIcon } from '../../public-vcard/constants/actionRegistry'
import { DoctorSetupFields } from '../../doctor-site/components/DoctorSetupFields'

const fieldProps = { fullWidth: true, size: 'small' as const, margin: 'dense' as const }
interface StepProps { values: OnboardingValues; register: UseFormRegister<OnboardingValues>; setValue: UseFormSetValue<OnboardingValues>; errors: FieldErrors<OnboardingValues>; onCheckSlug: () => void; slugMessage: string }

export function ProfileTypeStep({ values, setValue }: StepProps) {
  const types = useQuery({ queryKey: ['business-types', values.entityType], queryFn: () => getBusinessTypes(values.entityType), staleTime: 5 * 60 * 1000 })
  return <div className="choice-grid">{(['person','business'] as const).map((type) => <button type="button" key={type} aria-pressed={values.entityType === type} className={`choice-card ${values.entityType === type ? 'selected' : ''}`} onClick={() => { setValue('entityType', type); setValue('category', ''); setValue('businessTypeId', ''); setValue('businessTypeLabel', ''); setValue('templateKey', 'generic'); setValue('enabledActions', []); setValue('actionUrls', {}) }}><span className="choice-icon" aria-hidden="true">{type === 'person' ? '◎' : '▦'}</span><strong>{type === 'person' ? 'Individual professional' : 'Business'}</strong><span>{type === 'person' ? 'For consultants, professionals and independent experts.' : 'For companies, shops, restaurants and organizations.'}</span></button>)}<TextField {...fieldProps} select label={values.entityType === 'person' ? 'Profession / type' : 'Business type'} value={values.businessTypeId} onChange={(event) => { const selected = types.data?.find((item) => item.id === event.target.value); setValue('businessTypeId', event.target.value); setValue('category', selected?.key ?? ''); setValue('businessTypeLabel', selected?.label ?? ''); setValue('templateKey', selected?.templateKey ?? 'generic'); setValue('enabledActions', []); setValue('actionUrls', {}) }} disabled={types.isLoading || !types.data?.length} error={types.isError} helperText={types.isError ? 'Could not load profile types. Check your connection and try again.' : undefined}>{types.data?.map((item) => <MenuItem key={item.id} value={item.id}>{item.label}</MenuItem>)}</TextField></div>
}
export function ProfessionalInfoStep({ values, setValue, register, errors, onCheckSlug, slugMessage }: StepProps) {
  return <div className="form-grid"><TextField {...fieldProps} label="Name / business name" value={values.displayName} onChange={(e) => { setValue('displayName', e.target.value, { shouldValidate: true }); setValue('slug', slugify(e.target.value)) }} error={Boolean(errors.displayName)} helperText={errors.displayName?.message}/><TextField {...fieldProps} label="Designation / business type" {...register('professionalTitle')}/><TextField {...fieldProps} label="Organization / company" {...register('organizationName')}/><TextField {...fieldProps} label="Years of experience" type="number" {...register('experience')}/><TextField {...fieldProps} label="Short description" multiline rows={3} {...register('description')}/><TextField {...fieldProps} label="Public URL slug" value={values.slug} onChange={(e) => setValue('slug', slugify(e.target.value))} onBlur={onCheckSlug} helperText={slugMessage || `vcard.saasium.in/v/${values.slug || 'your-card'}`}/></div>
}
export function ContactInfoStep({ values, setValue, register, errors }: StepProps) {
  return <div className="form-grid contact-groups">
    <section className="field-group"><div className="field-group-heading"><strong>Contact details</strong><span>How customers can reach you directly</span></div><div className="field-group-fields">
      <TextField {...fieldProps} label="Primary phone" {...register('phone')} error={Boolean(errors.phone)} helperText={errors.phone?.message}/><div className="whatsapp-field"><FormControlLabel control={<Checkbox checked={values.usePhoneForWhatsapp} onChange={(e) => setValue('usePhoneForWhatsapp', e.target.checked)}/>} label="Use this number for WhatsApp"/>{!values.usePhoneForWhatsapp && <TextField {...fieldProps} label="WhatsApp number" {...register('whatsapp')}/>}</div><TextField {...fieldProps} label="Business email" {...register('businessEmail')}/>
    </div></section>
    <section className="field-group"><div className="field-group-heading"><strong>Online presence</strong><span>Add a website people can explore</span></div><div className="field-group-fields"><TextField {...fieldProps} label="Website" {...register('website')}/></div></section>
    <section className="field-group"><div className="field-group-heading"><strong>Location</strong><span>Help nearby customers find you</span></div><div className="field-group-fields"><TextField {...fieldProps} label="Business address" {...register('address')}/><TextField {...fieldProps} label="City" {...register('city')}/><TextField {...fieldProps} label="State" {...register('state')}/><TextField {...fieldProps} label="Country" {...register('country')}/><TextField {...fieldProps} label="Google Maps URL" {...register('mapsUrl')}/></div></section>
  </div>
}
export function ActionsThemeStep({ values, setValue, profileId, onSavePayoutDetails }: StepProps & { profileId?: string; onSavePayoutDetails: () => Promise<void> }) {
  const [savingPayout, setSavingPayout] = useState(false)
  const [payoutSaved, setPayoutSaved] = useState(false)
  const [payoutError, setPayoutError] = useState('')
  const { data: catalog = [], isLoading, isError } = useQuery({
    queryKey: ['onboarding-action-catalog', values.entityType, values.businessTypeId],
    queryFn: () => getActionCatalog(values.entityType, values.businessTypeId),
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(values.businessTypeId),
  })
  const enabledActions = values.enabledActions ?? []
  const enabledActionKey = JSON.stringify(enabledActions)
  const initializedTypes = useRef(new Set<string>())
  useEffect(() => {
    if (!catalog.length) return
    const currentActions = JSON.parse(enabledActionKey) as string[]
    if (!initializedTypes.current.has(values.businessTypeId)) {
      initializedTypes.current.add(values.businessTypeId)
      if (!currentActions.length) setValue('enabledActions', catalog.filter((action) => action.defaultEnabled || action.required).map((action) => action.type))
    }
  }, [catalog, enabledActionKey, setValue, values.businessTypeId])

  const coreActions = catalog.filter((action) => action.isCore)
  const additionalActions = catalog.filter((action) => !action.isCore)
  const toggleAction = (type: string) => setValue('enabledActions', enabledActions.includes(type) ? enabledActions.filter((item) => item !== type) : [...enabledActions, type])

  return <div className="actions-theme-step">
    <section className="action-section">
      <div className="action-section-heading"><div><span className="action-section-kicker">READY WHEN YOU ARE</span><h3>Essential ways to connect</h3><p>These common actions start enabled. Save contact is always included on your card.</p></div><span className="action-count">{enabledActions.length + 1} selected</span></div>
      <div className="action-option-grid core-action-grid">
        <div className="action-option-card action-option-fixed" aria-label="Save contact is always included"><span className="action-option-icon"><ContentCopyRoundedIcon/></span><span className="action-option-copy"><strong>Save contact</strong><small>Always included on your card</small></span><span className="action-option-status">Always on</span></div>
        {coreActions.map((action) => <ActionOptionCard key={action.id} action={action} selected={enabledActions.includes(action.type)} onClick={() => toggleAction(action.type)}/>) }
      </div>
    </section>

    <section className="action-section additional-action-section">
      <div className="action-section-heading"><div><span className="action-section-kicker">FOR {(values.businessTypeLabel || values.category).replace(/_/g, ' ').toUpperCase()}</span><h3>Additional actions</h3><p>Choose the actions that fit your work. Add a destination for each selected action.</p></div></div>
      {isLoading && <p className="catalog-status">Loading available actions…</p>}
      {isError && <Alert severity="error">Available actions couldn’t be loaded. You can continue and try again later.</Alert>}
      {!isLoading && !isError && additionalActions.length === 0 && <p className="catalog-status">No additional actions are available for this profile type yet.</p>}
      {!isLoading && !isError && additionalActions.length > 0 && <div className="action-option-grid">{additionalActions.map((action) => <ActionOptionCard key={action.id} action={action} selected={enabledActions.includes(action.type)} onClick={() => toggleAction(action.type)}/>)}</div>}
      {catalog.filter((action) => enabledActions.includes(action.type) && action.urlRequired).map((action) => <TextField key={action.type} {...fieldProps} className="action-destination-field" label={`${action.label} URL`} placeholder="https://" value={values.actionUrls[action.type] ?? ''} onChange={(event) => setValue('actionUrls', { ...values.actionUrls, [action.type]: event.target.value })} helperText="Use the complete link, including https://"/>)}
    </section>

    {enabledActions.includes('book_appointment') && <section className="action-section payout-details-section"><div className="action-section-heading"><div><span className="action-section-kicker">BOOKING PAYOUTS</span><h3>Bank details for appointment earnings</h3><p>Add the account where booking earnings should be paid. Details are saved securely with your payout account.</p></div></div><div className="payout-details-fields"><TextField {...fieldProps} label="Account holder name" autoComplete="name" value={values.payoutAccountHolderName} onChange={(event) => setValue('payoutAccountHolderName', event.target.value)}/><TextField {...fieldProps} label="Bank account number" autoComplete="off" value={values.payoutAccountNumber} onChange={(event) => setValue('payoutAccountNumber', event.target.value.replace(/[^\d ]/g, ''))}/><TextField {...fieldProps} label="IFSC code" autoComplete="off" value={values.payoutIfsc} onChange={(event) => setValue('payoutIfsc', event.target.value.toUpperCase())}/><Button type="button" variant="outlined" disabled={savingPayout || !values.payoutAccountHolderName.trim() || !/^\d{8,18}$/.test(values.payoutAccountNumber.replaceAll(' ', '')) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(values.payoutIfsc.trim().toUpperCase())} onClick={() => { setSavingPayout(true); setPayoutError(''); setPayoutSaved(false); void onSavePayoutDetails().then(() => setPayoutSaved(true)).catch((error: unknown) => setPayoutError(error instanceof Error ? error.message : 'Could not save payout details.')).finally(() => setSavingPayout(false)) }}>{savingPayout ? 'Saving securely…' : 'Save bank details'}</Button></div>{payoutError && <Alert severity="error" sx={{ mt: 1 }}>{payoutError}</Alert>}{payoutSaved && <Alert severity="success" sx={{ mt: 1 }}>Bank details were saved securely to your payout account.</Alert>}<p className="payout-security-note">Payout setup requires wallet access for this profession and an enabled payout provider.</p></section>}

    <section className="action-section complete-profile-option">
      <FormControlLabel control={<Checkbox checked={values.showCompleteProfile} onChange={(event) => setValue('showCompleteProfile', event.target.checked)}/>} label={<span><strong>Show “View complete professional profile”</strong><small>Add this button to your vCard for visitors who want to see more.</small></span>}/>
    </section>

    {values.showCompleteProfile && values.templateKey === 'doctor' && <DoctorSetupFields
      sections={values.doctorSections}
      setSections={(sections) => setValue('doctorSections', sections, { shouldDirty: true })}
      locations={values.doctorLocations}
      setLocations={(locations) => setValue('doctorLocations', locations, { shouldDirty: true })}
      profileId={profileId}
      defaultLocation={{ label: 'Main clinic', address: values.address, city: values.city, state: values.state, country: values.country, mapsUrl: values.mapsUrl }}
    />}

  </div>
}

function ActionOptionCard({ action, selected, onClick }: { action: ActionCatalogItem; selected: boolean; onClick: () => void }) {
  return <button type="button" className={`action-option-card ${selected ? 'selected' : ''}`} aria-pressed={selected} onClick={onClick}>
    <span className="action-option-icon">{getActionIcon(action.icon)}</span>
    <span className="action-option-copy"><strong>{action.label}</strong><small>{action.description}</small></span>
    <span className="action-option-status" aria-hidden="true">{selected ? '✓' : '+'}</span>
  </button>
}
export function PreviewStep({ values, setValue, onCheckSlug, slugMessage }: StepProps) {
  return <><TextField {...fieldProps} label="Public URL slug" value={values.slug} onChange={(e)=>setValue('slug',slugify(e.target.value))} onBlur={onCheckSlug} helperText={slugMessage || `vcard.saasium.in/v/${values.slug}`}/><Alert severity="info">Your edits appear in the live preview below. You can go back to change any details.</Alert></>
}
