import { useQuery } from '@tanstack/react-query'
import { getCompleteProfile } from '../services/completeProfile.service'

export function useCompleteProfile(shortUrl: string | undefined) {
  return useQuery({
    queryKey: ['complete-profile', shortUrl],
    queryFn: () => shortUrl ? getCompleteProfile(shortUrl) : Promise.resolve(null),
    enabled: Boolean(shortUrl),
    staleTime: 5 * 60 * 1000,
  })
}
