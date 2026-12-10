import { Typography } from '@mui/material'
import type { PublicVCardResponse } from '../../../shared/types/publicVCard.types'
import { PublicVCardPage } from '../../public-vcard/pages/PublicVCardPage'

export function ProfileLivePreview({ profile }: { profile: PublicVCardResponse }) {
  return <aside className="wizard-aside"><div className="preview-aside-heading"><div><span className="preview-label">LIVE PREVIEW</span><Typography variant="h6">Your digital card</Typography></div><span className="preview-live-status">Updates as you edit</span></div><div className="live-preview"><PublicVCardPage previewData={profile}/></div></aside>
}
