import { ApiError, apiRequest } from '../../../shared/services/apiClient'
import type { CompleteProfileResponse } from '../types/completeProfile.types'

export async function getCompleteProfile(shortUrl: string): Promise<CompleteProfileResponse | null> {
  try { return await apiRequest<CompleteProfileResponse>(`/public/profiles/${encodeURIComponent(shortUrl)}/complete`) }
  catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}
