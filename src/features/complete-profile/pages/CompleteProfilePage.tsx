import type { CSSProperties } from 'react'
import CircularProgress from '@mui/material/CircularProgress'
import { Link, useParams } from 'react-router-dom'
import { ProfileFooter } from '../components/ProfileFooter'
import { ProfileHeader } from '../components/ProfileHeader'
import { ProfileHero } from '../components/ProfileHero'
import { ProfileSectionRenderer } from '../components/ProfileSectionRenderer'
import { getRenderableSections } from '../utils/profileSection.utils'
import { useCompleteProfile } from '../hooks/useCompleteProfile'
import './complete-profile.css'
import { DoctorProfilePage } from '../../doctor-site/pages/DoctorProfilePage'

export function CompleteProfilePage() {
  const { shortUrl } = useParams()
  const query = useCompleteProfile(shortUrl)

  if (query.isLoading) return <main className="full-profile-state"><CircularProgress size={30}/><p>Loading professional profile…</p></main>
  if (query.isError || !query.data) return <main className="full-profile-state"><div className="full-profile-state-mark">S</div><h1>{query.isError ? 'This profile is unavailable right now' : 'Profile not found'}</h1><p>Go back to the digital card to continue.</p><Link to={`/v/${shortUrl ?? ''}`}>← Back to digital card</Link></main>

  const profile = query.data
  if (profile.profile.templateKey === 'doctor') return <DoctorProfilePage profile={profile}/>
  const sections = getRenderableSections(profile)
  const accent = /^#[\da-f]{6}$/i.test(profile.profile.themeColor) ? profile.profile.themeColor : '#174D3F'

  return <main className="full-profile-page" style={{ '--full-profile-accent': accent } as CSSProperties}>
    <ProfileHeader profile={profile.profile} sections={sections}/>
    <div className="full-profile-content">
      <ProfileHero profile={profile}/>
      <ProfileSectionRenderer sections={sections} profile={profile}/>
    </div>
    <ProfileFooter displayName={profile.profile.organizationName || profile.profile.displayName}/>
  </main>
}
