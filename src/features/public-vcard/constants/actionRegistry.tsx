import type { ReactNode } from 'react'
import CallOutlinedIcon from '@mui/icons-material/CallOutlined'
import DirectionsOutlinedIcon from '@mui/icons-material/DirectionsOutlined'
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined'
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined'
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded'
import LinkRoundedIcon from '@mui/icons-material/LinkRounded'
import LocalHotelOutlinedIcon from '@mui/icons-material/LocalHotelOutlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined'
import WhatsAppIcon from '@mui/icons-material/WhatsApp'
import BusinessCenterOutlinedIcon from '@mui/icons-material/BusinessCenterOutlined'
import { safeExternalUrl } from '../../../shared/utils/url.utils'
import type { ProfileAction } from '../../../shared/types/publicVCard.types'

interface ActionDefinition { icon: ReactNode; resolveHref: (action: ProfileAction) => string | null }
const external = (action: ProfileAction) => safeExternalUrl(action.url)
const valueLink = (prefix: string, action: ProfileAction) => action.value ? `${prefix}${action.value}` : null

export const actionRegistry: Record<string, ActionDefinition> = {
  book_appointment: { icon: <EventAvailableOutlinedIcon />, resolveHref: external },
  book_consultation: { icon: <EventAvailableOutlinedIcon />, resolveHref: external },
  reserve_table: { icon: <EventAvailableOutlinedIcon />, resolveHref: external },
  view_menu: { icon: <MenuBookOutlinedIcon />, resolveHref: external },
  order_online: { icon: <ShoppingBagOutlinedIcon />, resolveHref: external },
  book_room: { icon: <LocalHotelOutlinedIcon />, resolveHref: external },
  view_rooms: { icon: <LocalHotelOutlinedIcon />, resolveHref: external },
  book_service: { icon: <EventAvailableOutlinedIcon />, resolveHref: external },
  view_services: { icon: <BusinessCenterOutlinedIcon />, resolveHref: external },
  view_properties: { icon: <BusinessCenterOutlinedIcon />, resolveHref: external },
  schedule_site_visit: { icon: <DirectionsOutlinedIcon />, resolveHref: external },
  request_quote: { icon: <EmailOutlinedIcon />, resolveHref: external },
  download_portfolio: { icon: <BusinessCenterOutlinedIcon />, resolveHref: external },
  shop_online: { icon: <ShoppingBagOutlinedIcon />, resolveHref: external },
  view_catalogue: { icon: <MenuBookOutlinedIcon />, resolveHref: external },
  call: { icon: <CallOutlinedIcon />, resolveHref: (action) => action.value ? `tel:${action.value.replace(/[^+\d]/g, '')}` : null },
  whatsapp: { icon: <WhatsAppIcon />, resolveHref: (action) => action.value ? `https://wa.me/${action.value.replace(/\D/g, '')}` : null },
  email: { icon: <EmailOutlinedIcon />, resolveHref: (action) => valueLink('mailto:', action) },
  website: { icon: <LanguageRoundedIcon />, resolveHref: external },
  directions: { icon: <DirectionsOutlinedIcon />, resolveHref: external },
  custom_link: { icon: <LinkRoundedIcon />, resolveHref: external },
}

const iconsByKey: Record<string, ReactNode> = {
  phone: <CallOutlinedIcon />, whatsapp: <WhatsAppIcon />, directions: <DirectionsOutlinedIcon />, map: <DirectionsOutlinedIcon />,
  email: <EmailOutlinedIcon />, calendar: <EventAvailableOutlinedIcon />, website: <LanguageRoundedIcon />, link: <LinkRoundedIcon />,
  hotel: <LocalHotelOutlinedIcon />, menu: <MenuBookOutlinedIcon />, shop: <ShoppingBagOutlinedIcon />, business: <BusinessCenterOutlinedIcon />,
}

export function resolveAction(action: ProfileAction): { href: string; icon: ReactNode } | null {
  if (!action.isVisible) return null
  const definition = actionRegistry[action.type]
  if (definition) {
    const href = definition.resolveHref(action)
    return href ? { href, icon: getActionIcon(action.icon) } : null
  }
  const href = safeExternalUrl(action.url)
  return href ? { href, icon: getActionIcon(action.icon) } : null
}

export function getActionIcon(type: string): ReactNode {
  return iconsByKey[type] ?? actionRegistry[type]?.icon ?? <LinkRoundedIcon />
}
