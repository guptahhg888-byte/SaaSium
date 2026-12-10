import type { PublicVCardResponse } from '../../../shared/types/publicVCard.types'
import { apiRequest } from '../../../shared/services/apiClient'

export async function getPublicVCard(slug: string): Promise<PublicVCardResponse | null> {
  try { return await apiRequest<PublicVCardResponse>(`/public/profiles/${encodeURIComponent(slug)}`) }
  catch (error) {
    if (error instanceof Error && 'status' in error && error.status === 404) return null
    throw error
  }
}
