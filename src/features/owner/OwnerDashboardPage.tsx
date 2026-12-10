import { useEffect, useState } from 'react'
import { Alert, Button, Card, CircularProgress, Typography } from '@mui/material'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, apiRequest } from '../../shared/services/apiClient'
import { listAllProfiles, listProfiles, type ProfileSummary } from '../onboarding/onboarding.service'
import './owner.css'

interface SessionUser { id: string; role: 'user' | 'admin' }

export function OwnerDashboardPage() {
  const navigate = useNavigate()
  const [profiles, setProfiles] = useState<ProfileSummary[]>([])
  const [currentUserId, setCurrentUserId] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void apiRequest<SessionUser>('/auth/me').then(async (user) => {
      if (active) {
        setCurrentUserId(user.id)
        setIsAdmin(user.role === 'admin')
      }
      return user.role === 'admin' ? listAllProfiles() : listProfiles()
    }).then((items) => { if (active) setProfiles(items) })
      .catch((reason: unknown) => {
        if (!active) return
        if (reason instanceof ApiError && reason.status === 401) navigate('/login', { replace: true })
        else setError(reason instanceof ApiError ? reason.message : 'Could not load your profiles.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [navigate])

  const canCreateProfile = isAdmin || profiles.length === 0
  return <main className="owner-page">
    <header className="owner-header"><Link className="owner-brand" to="/dashboard"><span>S</span>SaaSium</Link><div className="owner-header-actions">{isAdmin && <Button component={Link} to="/admin/business-types">Admin access</Button>}<Button onClick={() => void apiRequest('/auth/logout', { method: 'POST' }).finally(() => navigate('/login'))}>Sign out</Button></div></header>
    <section className="owner-content">
      <div className="owner-heading"><div><span className="owner-kicker">{isAdmin ? 'ADMIN WORKSPACE' : 'YOUR WORKSPACE'}</span><Typography variant="h1">{isAdmin ? 'All profiles' : 'Manage your profile'}</Typography><p>{isAdmin ? 'Review profiles across all SaaSium users.' : 'Update your public content and view earnings from booking-enabled profiles.'}</p></div>{canCreateProfile && <Button variant="contained" onClick={() => navigate('/onboarding')}>Create profile</Button>}</div>
      {error && <Alert severity="error">{error}</Alert>}
      {loading ? <div className="owner-loading"><CircularProgress size={28}/></div> : profiles.length === 0 ? <Card className="owner-empty"><Typography variant="h5">{isAdmin ? 'No profiles yet' : 'Your workspace is ready'}</Typography><p>{isAdmin ? 'Profiles will appear here after users create them.' : 'Create your digital profile to get started.'}</p>{canCreateProfile && <Button variant="contained" onClick={() => navigate('/onboarding')}>Start onboarding</Button>}</Card> : <div className="owner-profile-grid">{profiles.map((profile) => {
        const isOwnProfile = profile.ownerId ? profile.ownerId === currentUserId : !isAdmin
        return <Card className="owner-profile-card" key={profile.id}>
          <div className="owner-profile-top"><div><span className={`owner-status ${profile.status}`}>{profile.status}</span><Typography variant="h5">{profile.displayName}</Typography><span className="owner-type">{profile.entityType === 'person' ? 'Professional' : 'Business'} · {profile.templateKey === 'doctor' ? 'Healthcare' : 'Digital profile'}</span>{isAdmin && profile.ownerEmail && <span className="owner-type owner-profile-owner">{profile.ownerName} · {profile.ownerEmail}</span>}</div><span className="owner-mark">{profile.displayName.slice(0, 1).toUpperCase()}</span></div>
          <div className="owner-card-actions">{profile.cmsAccess && isOwnProfile && <Button variant="contained" onClick={() => navigate(`/profiles/${profile.id}/edit`)}>Manage content</Button>}{profile.walletAccess && (isOwnProfile || isAdmin) && <Button variant="outlined" onClick={() => navigate(isAdmin && profile.ownerId ? `/wallet?ownerId=${profile.ownerId}&profileId=${profile.id}` : `/wallet?profileId=${profile.id}`)}>Wallet</Button>}{profile.status === 'published' && profile.slug && <Button component={Link} to={`/v/${profile.slug}`}>View profile</Button>}</div>
          {!profile.cmsAccess && <p className="owner-access-note">Content management is not enabled for this profile type.</p>}
        </Card>
      })}</div>}
    </section>
  </main>
}
