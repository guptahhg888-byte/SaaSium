import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'

const configured = Boolean(process.env.DATABASE_URL && process.env.SESSION_SECRET && process.env.FRONTEND_URL)

describe.skipIf(!configured)('API integration', () => {
  let app: (typeof import('../app.js'))['app']
  let close: (() => Promise<void>) | undefined
  let removeUser: (() => Promise<void>) | undefined
  const origin = process.env.FRONTEND_URL ?? 'http://localhost:5173'
  const email = `integration-${crypto.randomUUID()}@example.test`
  const profileEmail = `profile-integration-${crypto.randomUUID()}@example.test`
  const walletEmail = `wallet-integration-${crypto.randomUUID()}@example.test`

  beforeAll(async () => {
    const api = await import('../app.js')
    app = api.app
    const { pool } = await import('../db/client.js')
    const { db } = await import('../db/client.js')
    const { users } = await import('../db/schema.js')
    const { eq } = await import('drizzle-orm')
    close = () => pool.end()
    removeUser = async () => { await db.delete(users).where(eq(users.email, email)); await db.delete(users).where(eq(users.email, profileEmail)); await db.delete(users).where(eq(users.email, walletEmail)) }
  })
  afterAll(async () => { await removeUser?.(); await close?.() })

  it('registers, creates a cookie session, returns business types and the action catalog', async () => {
    const agent = request.agent(app)
    const registration = await agent.post('/api/v1/auth/register').set('Origin', origin).send({ fullName: 'Integration User', email, password: 'integration-password-123' }).expect(201)
    expect(registration.body.data.user.email).toBe(email)
    expect(registration.headers['set-cookie']?.[0]).toContain('HttpOnly')
    await agent.get('/api/v1/auth/me').expect(200)
    const types = await agent.get('/api/v1/business-types?entityType=business').expect(200)
    expect(types.body.data.length).toBeGreaterThan(0)
    const food = types.body.data.find((item: { key: string }) => item.key === 'food')
    expect(food).toBeDefined()
    const actions = await agent.get(`/api/v1/actions?entityType=business&businessTypeId=${food.id}`).expect(200)
    expect(actions.body.data.some((item: { key: string }) => item.key === 'reserve_table')).toBe(true)
    const catalogCases = [
      ['person', 'healthcare', 'book_appointment'], ['person', 'legal', 'book_consultation'], ['person', 'consulting', 'download_portfolio'],
      ['business', 'hospitality', 'book_room'], ['business', 'beauty', 'book_service'], ['business', 'real_estate', 'view_properties'], ['business', 'retail', 'shop_online'],
    ] as const
    for (const [entityType, key, expectedAction] of catalogCases) {
      const catalogTypes = await agent.get(`/api/v1/business-types?entityType=${entityType}`).expect(200)
      const option = catalogTypes.body.data.find((item: { key: string }) => item.key === key) as { id: string } | undefined
      expect(option).toBeDefined()
      const catalog = await agent.get(`/api/v1/actions?entityType=${entityType}&businessTypeId=${option!.id}`).expect(200)
      expect(catalog.body.data.some((item: { key: string }) => item.key === expectedAction)).toBe(true)
    }
    await agent.post('/api/v1/auth/logout').set('Origin', origin).expect(204)
    await agent.get('/api/v1/auth/me').expect(401)
  })

  it('persists, publishes and publicly maps a profile without exposing private contacts', async () => {
    const agent = request.agent(app)
    await agent.post('/api/v1/auth/register').set('Origin', origin).send({ fullName: 'Profile Integration User', email: profileEmail, password: 'integration-password-123' }).expect(201)
    const types = await agent.get('/api/v1/business-types?entityType=business').expect(200)
    const food = types.body.data.find((item: { key: string }) => item.key === 'food') as { id: string }
    const catalog = await agent.get(`/api/v1/actions?entityType=business&businessTypeId=${food.id}`).expect(200)
    expect(catalog.body.data.some((item: { key: string }) => item.key === 'reserve_table')).toBe(true)
    const create = (name: string) => ({
      entityType: 'business', businessTypeId: food.id, displayName: name, slug: 'integration-cafe', description: 'A neighborhood cafe with seasonal food.',
      contacts: [
        { type: 'phone', label: 'Cafe', value: '+15550100000', isPrimary: true, isPublic: true },
        { type: 'email', label: 'Private email', value: 'private@example.test', isPrimary: false, isPublic: false },
      ],
      locations: [{ address: '10 Main Street', city: 'Indore', country: 'India', isPrimary: true, isPublic: true }],
      actions: [
        { key: 'call', value: '+15550100000', isVisible: true, placement: 'main', priority: 'primary' },
        { key: 'reserve_table', destinationUrl: 'https://example.test/book', isVisible: true, placement: 'main', priority: 'primary' },
      ],
    })
    const draftResponse = await agent.post('/api/v1/profiles').set('Origin', origin).send(create('Integration Cafe')).expect(201)
    const draft = draftResponse.body.data as { profile: { id: string; slug: string }; publicUrl: string }
    expect(draft.profile.id).toMatch(/^[0-9a-f-]{36}$/i)
    await request(app).get(`/api/v1/public/profiles/${draft.profile.slug}`).expect(404)
    const invalidAction = await agent.post('/api/v1/profiles').set('Origin', origin).send({ ...create('Invalid Cafe'), actions: [{ key: 'book_room', destinationUrl: 'https://example.test/room' }] }).expect(400)
    expect(invalidAction.body.error.code).toBe('ACTION_NOT_ALLOWED')
    const incomplete = await agent.post('/api/v1/profiles').set('Origin', origin).send({ ...create('Incomplete Cafe'), contacts: [], actions: [] }).expect(201)
    await agent.post(`/api/v1/profiles/${incomplete.body.data.profile.id}/publish`).set('Origin', origin).send({}).expect(400)
    await agent.post(`/api/v1/profiles/${draft.profile.id}/publish`).set('Origin', origin).send({}).expect(200)
    await agent.get('/api/v1/wallet').expect(403)
    const publicProfile = await request(app).get(`/api/v1/public/profiles/${draft.profile.slug}`).expect(200)
    expect(publicProfile.body.data.profile.status).toBe('published')
    expect(publicProfile.body.data.contacts.some((item: { value: string }) => item.value === 'private@example.test')).toBe(false)
    expect(publicProfile.body.data.actions.some((item: { type: string }) => item.type === 'reserve_table')).toBe(true)
    const complete = await request(app).get(`/api/v1/public/profiles/${draft.profile.slug}/complete`).expect(200)
    expect(complete.body.data.pageConfig.sections.some((section: { type: string }) => section.type === 'about')).toBe(true)
    const another = await agent.post('/api/v1/profiles').set('Origin', origin).send(create('Another Cafe')).expect(201)
    expect(another.body.data.profile.slug).not.toBe(draft.profile.slug)
  })

  it('enables an empty wallet only for an owner whose profile type grants booking appointment access', async () => {
    const agent = request.agent(app)
    await agent.post('/api/v1/auth/register').set('Origin', origin).send({ fullName: 'Wallet Integration User', email: walletEmail, password: 'integration-password-123' }).expect(201)
    const types = await agent.get('/api/v1/business-types?entityType=person').expect(200)
    const healthcare = types.body.data.find((item: { key: string }) => item.key === 'healthcare') as { id: string }
    const profile = await agent.post('/api/v1/profiles').set('Origin', origin).send({
      entityType: 'person', businessTypeId: healthcare.id, displayName: 'Wallet Doctor', slug: 'wallet-doctor',
      contacts: [{ type: 'phone', label: 'Clinic', value: '+919876543210', isPrimary: true, isPublic: true }],
      actions: [{ key: 'book_appointment', isVisible: true, placement: 'main', priority: 'primary' }],
    }).expect(201)
    const emptyWallet = await agent.get('/api/v1/wallet').expect(200)
    expect(emptyWallet.body.data.availableAmount).toBe(0)
    await agent.post(`/api/v1/profiles/${profile.body.data.profile.id}/publish`).set('Origin', origin).send({}).expect(200)
    const wallet = await agent.get('/api/v1/wallet').expect(200)
    expect(wallet.body.data).toMatchObject({ currency: 'INR', pendingAmount: 0, availableAmount: 0, processingAmount: 0, withdrawnAmount: 0, canWithdraw: false })
  })
})
