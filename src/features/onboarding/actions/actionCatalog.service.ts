import { apiRequest } from '../../../shared/services/apiClient'

export type ActionEntityType = 'person' | 'business'

export interface ActionCatalogItem {
  id: string
  type: string
  label: string
  description: string
  icon: string
  isCore: boolean
  defaultEnabled: boolean
  required: boolean
  urlRequired: boolean
  destinationKind: string
}

interface ActionCatalogDto {
  id: string
  key: string
  label: string
  description: string | null
  iconKey: string
  destinationKind: string
  isCore: boolean
  defaultEnabled: boolean
  required: boolean
}

const labels = new Map<string, string>()
export const getActionLabel = (type: string) => labels.get(type) ?? type.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

export async function getActionCatalog(entityType: ActionEntityType, businessTypeId: string): Promise<ActionCatalogItem[]> {
  if (!businessTypeId) return []
  const query = new URLSearchParams({ entityType, businessTypeId })
  const rows = await apiRequest<ActionCatalogDto[]>(`/actions?${query}`)
  return rows.map((row) => {
    labels.set(row.key, row.label)
    return { id: row.id, type: row.key, label: row.label, description: row.description ?? '', icon: row.iconKey, isCore: row.isCore, defaultEnabled: row.defaultEnabled, required: row.required, urlRequired: row.destinationKind === 'url', destinationKind: row.destinationKind }
  })
}
