import { useQuery } from '@tanstack/react-query'
import { getPublicVCard } from '../services/publicVCard.service'

export function usePublicVCard(slug: string | undefined) {
  return useQuery({
    queryKey: ['public-vcard', slug],
    queryFn: () => slug ? getPublicVCard(slug) : Promise.resolve(null),
    enabled: Boolean(slug),
  })
}
