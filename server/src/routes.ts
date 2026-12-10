import { Router } from 'express'
import { authRouter } from './modules/auth/auth.routes.js'
import { businessTypesRouter } from './modules/business-types/business-types.routes.js'
import { actionsRouter } from './modules/actions/actions.routes.js'
import { profilesRouter } from './modules/profiles/profiles.routes.js'
import { publicVCardRouter } from './modules/public-vcard/public-vcard.routes.js'
import { walletRouter, walletWebhookRouter } from './modules/wallet/wallet.routes.js'
import { asyncHandler } from './shared/async-handler.js'
import { requireAuth } from './middleware/auth.js'
import type { AuthenticatedRequest } from './shared/types.js'
import { listOwnedProfiles } from './modules/profiles/profiles.service.js'
import { subscriptionInquiriesRouter } from './modules/subscriptions/subscription-inquiries.routes.js'

export const apiRouter = Router()
apiRouter.use('/auth', authRouter)
apiRouter.use('/business-types', businessTypesRouter)
apiRouter.use('/actions', actionsRouter)
apiRouter.use('/profiles', profilesRouter)
apiRouter.use('/public/profiles', publicVCardRouter)
apiRouter.use('/public/subscription-inquiries', subscriptionInquiriesRouter)
apiRouter.use('/webhooks', walletWebhookRouter)
apiRouter.use('/wallet', walletRouter)
apiRouter.get('/me/profiles', requireAuth, asyncHandler(async (request, response) => {
  response.json({ data: await listOwnedProfiles((request as AuthenticatedRequest).userId!) })
}))
