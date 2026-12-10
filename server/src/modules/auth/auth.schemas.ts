import { z } from 'zod'

export const loginSchema = z.object({ email: z.email().trim().max(320), password: z.string().min(1).max(128) })
