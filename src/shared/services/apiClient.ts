const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}/api/v1${path}`, {
      ...init,
      credentials: 'include',
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    })
  } catch {
    throw new ApiError(`Can't reach the SaaSium API at ${apiBaseUrl}. Start the backend and confirm PostgreSQL is running.`, 0, 'API_UNAVAILABLE')
  }
  if (response.status === 204) return undefined as T
  const payload = await response.json() as { data?: T; error?: { code?: string; message?: string; details?: unknown } }
  if (!response.ok) throw new ApiError(payload.error?.message ?? 'The request could not be completed.', response.status, payload.error?.code ?? 'REQUEST_FAILED', payload.error?.details)
  if (!('data' in payload)) throw new ApiError('The server returned an invalid response.', response.status, 'INVALID_RESPONSE')
  return payload.data as T
}
