import { Button, Card, CircularProgress, Typography } from '@mui/material'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getOwnedProfile } from '../onboarding.service'

export function PublishSuccessPage() {
  const navigate = useNavigate()
  const { profileId } = useParams()
  const query = useQuery({ queryKey: ['owned-profile', profileId], queryFn: () => profileId ? getOwnedProfile(profileId) : Promise.resolve(null), enabled: Boolean(profileId) })
  const profile = query.data
  const url = profile?.publicUrl
  if (query.isLoading) return <main className="registration-page"><Card className="success-card"><CircularProgress size={28}/><Typography>Loading your published card…</Typography></Card></main>
  if (!profile || !url) return <main className="registration-page"><Card className="success-card"><Typography variant="h4">Your profile could not be loaded</Typography><Typography color="text.secondary">Sign in again to view your published card.</Typography><Button component={Link} to="/login">Return to sign in</Button></Card></main>
  return <main className="registration-page"><Card className="success-card"><div className="success-check">✓</div><Typography variant="h4">Your digital visiting card is live!</Typography><Typography color="text.secondary">Your professional identity is ready to share.</Typography><a className="published-url" href={url}>{url}</a><div className="success-qr"><QRCodeSVG value={url} size={144} bgColor="#ffffff" fgColor="#193e32" level="M"/></div><div className="success-actions"><Button variant="contained" onClick={()=>navigate(`/v/${profile.profile.slug}`)}>Preview digital card</Button><Button onClick={()=>navigate('/dashboard')}>Manage profile</Button><Button onClick={()=>void navigator.clipboard.writeText(url)}>Copy profile URL</Button></div></Card></main>
}
