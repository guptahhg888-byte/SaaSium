import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '../../db/client.js'
import { actions, appointments, businessTypeActions, businessTypes, profileActions, profileContacts, profileLinks, profileLocations, profilePublicUrls, profileSections, profiles, users } from '../../db/schema.js'
import { AppError } from '../../shared/errors.js'
import { slugify } from '../../shared/slug.js'
import { env } from '../../config/env.js'
import { z } from 'zod'
import type { ProfileWriteInput } from './profile.schemas.js'

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null } catch { return null }
}

async function chooseSlug(candidate: string): Promise<string> {
  const base = slugify(candidate)
  for (let suffix = 0; suffix < 100; suffix += 1) {
    const tail = suffix === 0 ? '' : `-${suffix + 1}`
    const value = `${base.slice(0, 48 - tail.length).replace(/-+$/g, '')}${tail}`
    const [found] = await db.select({ id: profilePublicUrls.id }).from(profilePublicUrls).where(and(eq(profilePublicUrls.slug, value), eq(profilePublicUrls.isActive, true))).limit(1)
    if (!found) return value
  }
  throw new AppError(409, 'SLUG_UNAVAILABLE', 'Could not reserve a URL for this profile. Try a different name.')
}

export async function isSlugAvailable(value: string, excludeProfileId?: string) {
  const slug = slugify(value)
  const rows = await db.select({ profileId: profilePublicUrls.profileId }).from(profilePublicUrls).where(and(eq(profilePublicUrls.slug, slug), eq(profilePublicUrls.isActive, true))).limit(1)
  return { slug, available: !rows[0] || rows[0].profileId === excludeProfileId }
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
async function validateAndPersistActions(tx: DbTransaction, profileId: string, businessTypeId: string, selected: NonNullable<ProfileWriteInput['actions']>, preserveExisting: boolean) {
  const allowed = await tx.select({ id: actions.id, key: actions.key, label: actions.label, destinationKind: actions.destinationKind, isRequired: businessTypeActions.isRequired })
    .from(businessTypeActions).innerJoin(actions, eq(actions.id, businessTypeActions.actionId))
    .where(and(eq(businessTypeActions.businessTypeId, businessTypeId), eq(businessTypeActions.isEnabled, true), eq(actions.isActive, true)))
  const byId = new Map(allowed.map((item) => [item.id, item]))
  const byKey = new Map(allowed.map((item) => [item.key, item]))
  const [existingActionSet] = preserveExisting ? await tx.select({ actions: profileActions.actions }).from(profileActions).where(eq(profileActions.profileId, profileId)).limit(1) : []
  const existingActionIds = existingActionSet?.actions.map((item) => item.actionId) ?? []
  const previouslyConfigured = existingActionIds.length ? await tx.select({ id: actions.id, key: actions.key, label: actions.label, destinationKind: actions.destinationKind, isRequired: actions.isRequired })
    .from(actions).where(inArray(actions.id, existingActionIds)) : []
  const previousById = new Map(previouslyConfigured.map((item) => [item.id, item]))
  const previousByKey = new Map(previouslyConfigured.map((item) => [item.key, item]))
  const chosen = selected.map((item) => {
    const definition = item.actionId ? byId.get(item.actionId) ?? previousById.get(item.actionId) : byKey.get(item.key ?? item.type ?? '') ?? previousByKey.get(item.key ?? item.type ?? '')
    if (!definition) throw new AppError(400, 'ACTION_NOT_ALLOWED', 'One or more selected actions are not available for this profile type.')
    const destinationUrl = safeUrl(item.destinationUrl ?? item.url)
    if ((item.destinationUrl || item.url) && !destinationUrl) throw new AppError(400, 'INVALID_ACTION_URL', 'Action destinations must use a valid http or https URL.')
    return { definition, item, destinationUrl }
  })
  const actionValues = chosen.map(({ definition, item, destinationUrl }, index) => ({
    actionId: definition.id, labelOverride: item.label ?? null, destinationUrl,
    value: item.value ?? null, configuration: item.configuration ?? {}, isVisible: item.isVisible ?? true,
    placement: item.placement ?? (index < 2 ? 'main' as const : 'secondary' as const),
    priority: item.priority ?? (index < 2 ? 'primary' as const : 'secondary' as const), sortOrder: item.sortOrder ?? index,
  }))
  await tx.insert(profileActions).values({ profileId, actions: actionValues }).onConflictDoUpdate({
    target: profileActions.profileId,
    set: { actions: actionValues, updatedAt: new Date() },
  })
}

async function replaceChildren(tx: DbTransaction, profileId: string, input: ProfileWriteInput, businessTypeId: string, preserveExistingActions: boolean): Promise<void> {
  if (input.actions) await validateAndPersistActions(tx, profileId, businessTypeId, input.actions, preserveExistingActions)
  if (input.contacts) {
    await tx.delete(profileContacts).where(eq(profileContacts.profileId, profileId))
    const contacts = { phone: [] as string[], whatsapp: [] as string[], email: [] as string[] }
    const visibility = { phone: true, whatsapp: true, email: true }
    for (const contact of input.contacts) {
      contacts[contact.type].push(contact.value)
      visibility[contact.type] = visibility[contact.type] && (contact.isPublic ?? true)
    }
    await tx.insert(profileContacts).values({
      profileId,
      phoneValues: contacts.phone,
      whatsappValues: contacts.whatsapp,
      emailValues: contacts.email,
      phoneIsPublic: visibility.phone,
      whatsappIsPublic: visibility.whatsapp,
      emailIsPublic: visibility.email,
    })
  }
  if (input.links) {
    const links = input.links.map((link) => ({ ...link, url: safeUrl(link.url) }))
    if (links.some((link) => !link.url)) throw new AppError(400, 'INVALID_LINK_URL', 'Links must use a valid http or https URL.')
    await tx.delete(profileLinks).where(eq(profileLinks.profileId, profileId))
    if (links.length) await tx.insert(profileLinks).values(links.map((link, index) => ({ profileId, type: link.type, label: link.label, url: link.url!, isPublic: link.isPublic ?? true, sortOrder: link.sortOrder ?? index })))
  }
  if (input.locations) {
    const existingLocations = await tx.select().from(profileLocations).where(eq(profileLocations.profileId, profileId))
    const existingById = new Map(existingLocations.map((location) => [location.id, location]))
    const retainedIds = new Set<string>()
    for (const [index, location] of input.locations.entries()) {
      const values = {
        label: location.label ?? null, address: location.address, city: location.city ?? null, state: location.state ?? null,
        postalCode: location.postalCode ?? null, country: location.country ?? null, mapsUrl: safeUrl(location.mapsUrl) ?? null,
        openingHours: location.openingHours === undefined ? null : location.openingHours,
        timezone: location.timezone ?? 'Asia/Kolkata', isPrimary: location.isPrimary ?? index === 0,
        isPublic: location.isPublic ?? true, sortOrder: location.sortOrder ?? index,
      }
      if (location.id) {
        const existing = existingById.get(location.id)
        if (!existing) throw new AppError(400, 'INVALID_LOCATION', 'One or more locations do not belong to this profile.')
        retainedIds.add(location.id)
        await tx.update(profileLocations).set({ ...values, openingHours: location.openingHours === undefined ? existing.openingHours : location.openingHours, timezone: location.timezone ?? existing.timezone, updatedAt: new Date() }).where(eq(profileLocations.id, location.id))
      } else {
        const [created] = await tx.insert(profileLocations).values({ profileId, ...values }).returning({ id: profileLocations.id })
        if (created) retainedIds.add(created.id)
      }
    }
    const removedIds = existingLocations.map(({ id }) => id).filter((id) => !retainedIds.has(id))
    if (removedIds.length) {
      const [futureBooking] = await tx.select({ id: appointments.id }).from(appointments).where(and(inArray(appointments.locationId, removedIds), eq(appointments.status, 'confirmed'), sql`${appointments.endsAt} > now()`)).limit(1)
      if (futureBooking) throw new AppError(409, 'LOCATION_HAS_APPOINTMENTS', 'A location with confirmed future appointments cannot be removed.')
      await tx.delete(profileLocations).where(inArray(profileLocations.id, removedIds))
    }
  }
  if (input.sections) {
    await tx.delete(profileSections).where(eq(profileSections.profileId, profileId))
    await tx.insert(profileSections).values({ profileId, sections: input.sections.map((section, index) => ({ sectionType: section.sectionType, title: section.title ?? null, subtitle: section.subtitle ?? null, content: section.content, layout: section.layout, isVisible: section.isVisible, sortOrder: section.sortOrder ?? index })) })
  }
  if (!input.sections) {
    if (input.description !== undefined) await syncProfileSection(tx, profileId, 'about', 'About', Boolean(input.description?.trim()), { paragraphs: input.description?.trim() ? [input.description] : [] })
    const [contactRow] = await tx.select().from(profileContacts).where(eq(profileContacts.profileId, profileId)).limit(1)
    const hasPublicContact = Boolean(contactRow && ((contactRow.phoneIsPublic && contactRow.phoneValues.length) || (contactRow.whatsappIsPublic && contactRow.whatsappValues.length) || (contactRow.emailIsPublic && contactRow.emailValues.length)))
    const [website] = await tx.select({ id: profileLinks.id }).from(profileLinks).where(and(eq(profileLinks.profileId, profileId), eq(profileLinks.type, 'website'), eq(profileLinks.isPublic, true))).limit(1)
    await syncProfileSection(tx, profileId, 'contact', 'Business information', Boolean(hasPublicContact || website), { items: [] })
    const [location] = await tx.select({ id: profileLocations.id }).from(profileLocations).where(and(eq(profileLocations.profileId, profileId), eq(profileLocations.isPublic, true))).limit(1)
    await syncProfileSection(tx, profileId, 'locations', 'Location', Boolean(location), { items: [] })
  }
}

async function syncProfileSection(tx: DbTransaction, profileId: string, type: string, title: string, isPresent: boolean, content: Record<string, unknown>): Promise<void> {
  const [sectionSet] = await tx.select().from(profileSections).where(eq(profileSections.profileId, profileId)).limit(1)
  const sections = [...(sectionSet?.sections ?? [])]
  const existingIndex = sections.findIndex((section) => section.sectionType === type)
  const existing = existingIndex >= 0 ? sections[existingIndex] : undefined
  if (existing && existing.content.source !== 'profile') return
  if (!isPresent) {
    if (existingIndex < 0) return
    sections.splice(existingIndex, 1)
  } else {
    const generated = { ...content, source: 'profile' }
    const nextSection = { sectionType: type, title, subtitle: null, content: generated, layout: existing?.layout ?? 'grid', isVisible: true, sortOrder: existing?.sortOrder ?? sections.length }
    if (existingIndex >= 0) sections[existingIndex] = nextSection
    else sections.push(nextSection)
  }
  await tx.insert(profileSections).values({ profileId, sections }).onConflictDoUpdate({
    target: profileSections.profileId,
    set: { sections, updatedAt: new Date() },
  })
}

export async function saveProfile(userId: string, input: ProfileWriteInput, profileId?: string) {
  const [businessType] = await db.select().from(businessTypes).where(and(eq(businessTypes.id, input.businessTypeId), eq(businessTypes.entityType, input.entityType), eq(businessTypes.isActive, true))).limit(1)
  if (!businessType) throw new AppError(400, 'INVALID_BUSINESS_TYPE', 'Choose an active type for this profile.')
  if (!profileId && !input.displayName) throw new AppError(400, 'DISPLAY_NAME_REQUIRED', 'Add a name before saving this profile.')
  if (profileId) {
    if (!businessType.cmsAccess) throw new AppError(403, 'CMS_NOT_AVAILABLE', 'Content management is not enabled for this profile type.')
    const [owned] = await db.select({ id: profiles.id, cmsAccess: businessTypes.cmsAccess }).from(profiles).innerJoin(businessTypes, eq(businessTypes.id, profiles.businessTypeId)).where(and(eq(profiles.id, profileId), eq(profiles.userId, userId), isNull(profiles.deletedAt))).limit(1)
    if (!owned) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
    if (!owned.cmsAccess) throw new AppError(403, 'CMS_NOT_AVAILABLE', 'Content management is not enabled for this profile type.')
  }
  const [existingUrl] = profileId ? await db.select().from(profilePublicUrls).where(and(eq(profilePublicUrls.profileId, profileId), eq(profilePublicUrls.isPrimary, true), eq(profilePublicUrls.isActive, true))).limit(1) : []
  const desiredSlug = input.slug?.trim() || input.displayName || ''
  const nextSlug = !profileId || (desiredSlug && slugify(desiredSlug) !== existingUrl?.slug) ? await chooseSlug(desiredSlug) : existingUrl?.slug
  let savedId: string
  let preserveExistingActions = false
  try {
    savedId = await db.transaction(async (tx) => {
      let id = profileId
      if (id) {
        const [owned] = await tx.select().from(profiles).where(and(eq(profiles.id, id), eq(profiles.userId, userId), isNull(profiles.deletedAt))).limit(1)
        if (!owned) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
        preserveExistingActions = owned.businessTypeId === businessType.id
        const [updated] = await tx.update(profiles).set({ businessTypeId: businessType.id, entityType: input.entityType, displayName: input.displayName ?? owned.displayName, professionalTitle: input.professionalTitle, organizationName: input.organizationName, description: input.description, experience: input.experience === '' ? null : input.experience == null ? owned.experience : Number(input.experience), avatarUrl: input.avatarUrl, logoUrl: input.logoUrl, theme: input.theme, fullProfileUrl: input.fullProfileUrl, showCompleteProfile: input.showCompleteProfile, updatedAt: new Date() }).where(eq(profiles.id, id)).returning({ id: profiles.id })
        if (!updated) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
        const [current] = await tx.select().from(profilePublicUrls).where(and(eq(profilePublicUrls.profileId, id), eq(profilePublicUrls.isPrimary, true), eq(profilePublicUrls.isActive, true))).limit(1)
        if (nextSlug && nextSlug !== current?.slug) {
          await tx.update(profilePublicUrls).set({ isPrimary: false, redirectToPrimary: true }).where(and(eq(profilePublicUrls.profileId, id), eq(profilePublicUrls.isPrimary, true)))
          await tx.insert(profilePublicUrls).values({ profileId: id, slug: nextSlug, isPrimary: true })
        }
      } else {
        const [actor] = await tx.select({ role: users.role }).from(users).where(eq(users.id, userId)).for('update').limit(1)
        if (!actor) throw new AppError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
        if (actor.role !== 'admin') {
          const [existingProfile] = await tx.select({ id: profiles.id }).from(profiles).where(and(eq(profiles.userId, userId), isNull(profiles.deletedAt))).limit(1)
          if (existingProfile) throw new AppError(409, 'PROFILE_LIMIT_REACHED', 'Each user can create one profile. Update your existing profile instead.')
        }
        const [inserted] = await tx.insert(profiles).values({ userId, businessTypeId: businessType.id, entityType: input.entityType, displayName: input.displayName!, professionalTitle: input.professionalTitle, organizationName: input.organizationName, description: input.description, experience: input.experience === '' ? null : input.experience == null ? null : Number(input.experience), avatarUrl: input.avatarUrl, logoUrl: input.logoUrl, theme: input.theme ?? 'sage', fullProfileUrl: input.fullProfileUrl, showCompleteProfile: input.showCompleteProfile ?? false }).returning({ id: profiles.id })
        if (!inserted) throw new Error('Profile could not be created.')
        id = inserted.id
        await tx.insert(profilePublicUrls).values({ profileId: id, slug: nextSlug!, isPrimary: true })
      }
      await replaceChildren(tx, id!, input, businessType.id, preserveExistingActions)
      return id!
    })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') throw new AppError(409, 'SLUG_UNAVAILABLE', 'That public URL was just claimed. Choose another URL.')
    throw error
  }
  return getOwnedProfile(userId, savedId)
}

export async function publishProfile(userId: string, profileId: string) {
  const detail = await getOwnedProfile(userId, profileId)
  if (!detail.profile.displayName.trim()) throw new AppError(400, 'PROFILE_INCOMPLETE', 'A profile name is required before publishing.')
  if (!detail.contacts.some((contact) => contact.type === 'phone' && contact.value.trim())) throw new AppError(400, 'PROFILE_INCOMPLETE', 'Add a phone number before publishing.')
  const availableActions = await db.select({ id: actions.id, key: actions.key, label: actions.label, destinationKind: actions.destinationKind, isRequired: sql<boolean>`${actions.isRequired} OR ${businessTypeActions.isRequired}` })
    .from(profiles).innerJoin(businessTypeActions, eq(businessTypeActions.businessTypeId, profiles.businessTypeId)).innerJoin(actions, eq(actions.id, businessTypeActions.actionId))
    .where(and(eq(profiles.id, profileId), eq(profiles.userId, userId), eq(businessTypeActions.isEnabled, true), eq(actions.isActive, true)))
  const configured = new Map(detail.actions.map((action) => [action.actionId, action]))
  for (const definition of availableActions) {
    const selected = configured.get(definition.id)
    if (definition.isRequired && !selected) throw new AppError(400, 'REQUIRED_ACTION_MISSING', `${definition.label} is required for this profile type.`)
    if (selected?.isVisible && definition.destinationKind === 'url' && !safeUrl(selected.url)) throw new AppError(400, 'ACTION_DESTINATION_REQUIRED', `${selected.label} needs a valid destination URL.`)
    if (selected?.isVisible && definition.destinationKind === 'email' && !z.email().safeParse(selected.value).success) throw new AppError(400, 'ACTION_DESTINATION_REQUIRED', `${selected.label} needs a valid email address.`)
    if (selected?.isVisible && definition.destinationKind === 'phone' && !selected.value) throw new AppError(400, 'ACTION_DESTINATION_REQUIRED', `${selected.label} needs a phone number.`)
  }
  await db.update(profiles).set({ status: 'published', publishedAt: new Date(), updatedAt: new Date() }).where(and(eq(profiles.id, profileId), eq(profiles.userId, userId)))
  return getOwnedProfile(userId, profileId)
}

export async function listOwnedProfiles(userId: string) {
  const rows = await db.select({ id: profiles.id, displayName: profiles.displayName, status: profiles.status, slug: profilePublicUrls.slug, businessTypeId: profiles.businessTypeId, entityType: profiles.entityType, updatedAt: profiles.updatedAt, walletAccess: businessTypes.walletAccess, cmsAccess: businessTypes.cmsAccess, templateKey: businessTypes.templateKey })
    .from(profiles).innerJoin(businessTypes, eq(businessTypes.id, profiles.businessTypeId)).leftJoin(profilePublicUrls, and(eq(profilePublicUrls.profileId, profiles.id), eq(profilePublicUrls.isPrimary, true), eq(profilePublicUrls.isActive, true)))
    .where(and(eq(profiles.userId, userId), isNull(profiles.deletedAt))).orderBy(desc(profiles.updatedAt))
  return rows
}

export async function listAllProfiles() {
  return db.select({ id: profiles.id, displayName: profiles.displayName, status: profiles.status, slug: profilePublicUrls.slug, businessTypeId: profiles.businessTypeId, entityType: profiles.entityType, updatedAt: profiles.updatedAt, walletAccess: businessTypes.walletAccess, cmsAccess: businessTypes.cmsAccess, templateKey: businessTypes.templateKey, ownerId: users.id, ownerName: users.fullName, ownerEmail: users.email })
    .from(profiles).innerJoin(users, eq(users.id, profiles.userId)).innerJoin(businessTypes, eq(businessTypes.id, profiles.businessTypeId)).leftJoin(profilePublicUrls, and(eq(profilePublicUrls.profileId, profiles.id), eq(profilePublicUrls.isPrimary, true), eq(profilePublicUrls.isActive, true)))
    .where(isNull(profiles.deletedAt)).orderBy(desc(profiles.updatedAt))
}

export async function getOwnedProfile(userId: string, profileId: string) {
  const [profile] = await db.select({ profile: profiles, typeKey: businessTypes.key, typeLabel: businessTypes.label, templateKey: businessTypes.templateKey, url: profilePublicUrls.slug })
    .from(profiles).innerJoin(businessTypes, eq(profiles.businessTypeId, businessTypes.id)).leftJoin(profilePublicUrls, and(eq(profilePublicUrls.profileId, profiles.id), eq(profilePublicUrls.isPrimary, true), eq(profilePublicUrls.isActive, true)))
    .where(and(eq(profiles.id, profileId), eq(profiles.userId, userId), isNull(profiles.deletedAt))).limit(1)
  if (!profile) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found.')
  return assembleProfile(profile.profile, profile.typeKey, profile.typeLabel, profile.templateKey, profile.url)
}

export async function getPublicProfile(slug: string, complete = false) {
  const [record] = await db.select({ profile: profiles, typeKey: businessTypes.key, typeLabel: businessTypes.label, templateKey: businessTypes.templateKey, url: profilePublicUrls.slug, redirectToPrimary: profilePublicUrls.redirectToPrimary })
    .from(profilePublicUrls).innerJoin(profiles, eq(profilePublicUrls.profileId, profiles.id)).innerJoin(businessTypes, eq(profiles.businessTypeId, businessTypes.id))
    .where(and(eq(profilePublicUrls.slug, slug), eq(profilePublicUrls.isActive, true), eq(profiles.status, 'published'), isNull(profiles.deletedAt))).limit(1)
  if (!record) return null
  if (complete && !record.profile.showCompleteProfile) return null
  if (!record.redirectToPrimary) return assembleProfile(record.profile, record.typeKey, record.typeLabel, record.templateKey, record.url, true, complete)
  const [primaryUrl] = await db.select({ slug: profilePublicUrls.slug }).from(profilePublicUrls).where(and(eq(profilePublicUrls.profileId, record.profile.id), eq(profilePublicUrls.isPrimary, true), eq(profilePublicUrls.isActive, true))).limit(1)
  return assembleProfile(record.profile, record.typeKey, record.typeLabel, record.templateKey, primaryUrl?.slug ?? record.url, true, complete)
}

async function assembleProfile(profile: typeof profiles.$inferSelect, typeKey: string, typeLabel: string, templateKey: string, slug: string | null, publicOnly = false, complete = false) {
  const contactRows = await db.select().from(profileContacts).where(eq(profileContacts.profileId, profile.id)).limit(1)
  const linkRows = await db.select().from(profileLinks).where(and(eq(profileLinks.profileId, profile.id), ...(publicOnly ? [eq(profileLinks.isPublic, true)] : []))).orderBy(asc(profileLinks.sortOrder))
  const locationRows = await db.select().from(profileLocations).where(and(eq(profileLocations.profileId, profile.id), ...(publicOnly ? [eq(profileLocations.isPublic, true)] : []))).orderBy(asc(profileLocations.sortOrder))
  const [actionSet] = await db.select({ actions: profileActions.actions }).from(profileActions).where(eq(profileActions.profileId, profile.id)).limit(1)
  const configuredActions = actionSet?.actions ?? []
  const actionIds = configuredActions.map((item) => item.actionId)
  const actionDefinitions = actionIds.length ? await db.select().from(actions).where(inArray(actions.id, actionIds)) : []
  const actionDefinitionsById = new Map(actionDefinitions.map((action) => [action.id, action]))
  const [sectionSet] = (complete || !publicOnly) ? await db.select().from(profileSections).where(eq(profileSections.profileId, profile.id)).limit(1) : []
  const sectionRows = (sectionSet?.sections ?? []).filter((section) => !publicOnly || section.isVisible).sort((a, b) => a.sortOrder - b.sortOrder)
  const contactRow = contactRows[0]
  const contacts = contactRow ? ([
    ...contactRow.phoneValues.map((value, index) => ({ id: `${contactRow.id}:phone:${index}`, type: 'phone' as const, label: 'Phone', value, isPrimary: index === 0, isPublic: contactRow.phoneIsPublic, sortOrder: index })),
    ...contactRow.whatsappValues.map((value, index) => ({ id: `${contactRow.id}:whatsapp:${index}`, type: 'whatsapp' as const, label: 'WhatsApp', value, isPrimary: index === 0, isPublic: contactRow.whatsappIsPublic, sortOrder: contactRow.phoneValues.length + index })),
    ...contactRow.emailValues.map((value, index) => ({ id: `${contactRow.id}:email:${index}`, type: 'email' as const, label: 'Email', value, isPrimary: index === 0, isPublic: contactRow.emailIsPublic, sortOrder: contactRow.phoneValues.length + contactRow.whatsappValues.length + index })),
  ]).filter((contact) => !publicOnly || contact.isPublic) : []
  const links = linkRows.map(({ id, type, label, url, isPublic }) => ({ id, type: type as 'website' | 'linkedin' | 'instagram' | 'facebook' | 'youtube' | 'appointment' | 'booking' | 'menu' | 'catalogue' | 'other', label, url, isPublic }))
  const locations = locationRows.map(({ id, label, address, city, state, postalCode, country, mapsUrl, openingHours, timezone, isPrimary }) => ({ id, label, address, city, state, postalCode, country, mapsUrl, openingHours, timezone, isPrimary }))
  const mappedActions = configuredActions.flatMap((item) => {
    const action = actionDefinitionsById.get(item.actionId)
    if (!action || (publicOnly && !item.isVisible)) return []
    return [{ id: `${profile.id}:${item.actionId}`, actionId: action.id, type: action.key, label: item.labelOverride ?? action.label, description: action.description, icon: action.iconKey, url: item.destinationUrl, value: item.value, priority: item.priority, placement: item.placement, isVisible: item.isVisible, sortOrder: item.sortOrder }]
  })
  const profileDto = {
    id: profile.id, slug: slug ?? '', entityType: profile.entityType, category: typeLabel, businessType: typeKey, businessTypeId: profile.businessTypeId, businessTypeKey: typeKey, businessTypeLabel: typeLabel, templateKey,
    displayName: profile.displayName, professionalTitle: profile.professionalTitle, organizationName: profile.organizationName, description: profile.description,
    experience: { value: profile.experience, label: profile.experience === null ? null : `${profile.experience}+ years experience`, isVisible: profile.experience !== null },
    avatar: profile.avatarUrl, logo: profile.logoUrl, website: links.find(({ type }) => type === 'website')?.url ?? null,
    fullProfileUrl: profile.fullProfileUrl, showCompleteProfile: profile.showCompleteProfile, theme: profile.theme, status: profile.status,
    themeColor: profile.theme === 'midnight' ? '#24344D' : profile.theme === 'rose' ? '#8A4359' : '#174D3F',
  }
  const publicUrl = `${(env.PUBLIC_PROFILE_BASE_URL ?? env.FRONTEND_URL).replace(/\/$/, '')}/v/${slug ?? ''}`
  const response = { profile: profileDto, contacts, links, locations, actions: mappedActions, qrCodeUrl: null, publicUrl }
  if (!complete && publicOnly) return response
  return { ...response, pageConfig: { templateKey, heroIntro: null, sections: sectionRows } }
}
