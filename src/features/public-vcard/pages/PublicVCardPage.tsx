import { useState } from 'react'
import { Alert, Avatar, Button, Card, CircularProgress, IconButton, Snackbar, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import FacebookRoundedIcon from '@mui/icons-material/FacebookRounded'
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined'
import InstagramIcon from '@mui/icons-material/Instagram'
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded'
import LinkedInIcon from '@mui/icons-material/LinkedIn'
import LinkRoundedIcon from '@mui/icons-material/LinkRounded'
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import QrCode2RoundedIcon from '@mui/icons-material/QrCode2Rounded'
import ShareRoundedIcon from '@mui/icons-material/ShareRounded'
import YouTubeIcon from '@mui/icons-material/YouTube'
import { QRCodeSVG } from 'qrcode.react'
import type { PublicVCardResponse, ProfileLink } from '../../../shared/types/publicVCard.types'
import { safeExternalUrl } from '../../../shared/utils/url.utils'
import { getActionIcon, resolveAction } from '../constants/actionRegistry'
import { usePublicVCard } from '../hooks/usePublicVCard'
import { createVCard } from '../utils/vCardGenerator'
import './public-vcard.css'

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
const iconForLink = (type: ProfileLink['type']) => {
  switch (type) {
    case 'linkedin': return <LinkedInIcon />
    case 'instagram': return <InstagramIcon />
    case 'facebook': return <FacebookRoundedIcon />
    case 'youtube': return <YouTubeIcon />
    case 'website': return <LanguageRoundedIcon />
    case 'appointment': return <EventAvailableOutlinedIcon />
    default: return <LinkRoundedIcon />
  }
}

function LoadingState() {
  return <main className="state-page"><div className="state-card"><CircularProgress size={28} /><Typography>Loading profile…</Typography></div></main>
}

function ErrorState({ notFound }: { notFound: boolean }) {
  return <main className="state-page"><div className="state-card"><div className="state-mark">S</div><Typography variant="h5">{notFound ? 'This profile is unavailable' : 'Something went wrong'}</Typography><Typography color="text.secondary">{notFound ? 'The link may be incorrect, or this profile is no longer public.' : 'Please refresh the page and try again.'}</Typography><a className="state-home" href="/v/dr-monika-shrivastava">Visit SaaSium</a></div></main>
}

function ProfileHeader({ onSave, onShare, copied }: { onSave: () => void; onShare: () => void; copied: boolean }) {
  return <header className="topbar"><a className="brand" href="/" aria-label="SaaSium home"><span className="brand-mark">S</span><span>saasium</span></a><div className="topbar-right"><span className="verified-note"><span className="verified-dot" /> Public profile</span><Button className="header-save" startIcon={<ShareRoundedIcon />} onClick={onShare}>{copied ? 'Link copied' : 'Share'}</Button><Button className="header-save header-save-desktop" variant="contained" startIcon={<ContentCopyRoundedIcon />} onClick={onSave}>Save contact</Button></div></header>
}

function Identity({ data }: { data: PublicVCardResponse }) {
  const { profile, locations } = data
  const location = locations.find((item) => item.isPrimary) ?? locations[0]
  const locationText = location ? [location.city, location.state].filter(Boolean).join(', ') : null
  return <section className="identity-block">
    <div className="identity-overline"><span className="identity-dot" /> {profile.category}</div>
    <Avatar className="profile-avatar" src={profile.avatar ?? profile.logo ?? undefined} alt={`${profile.displayName} profile image`}>{initials(profile.displayName)}</Avatar>
    <Typography component="h1" className="profile-name">{profile.displayName}</Typography>
    {profile.professionalTitle && <Typography className="profile-title">{profile.professionalTitle}</Typography>}
    {profile.organizationName && <div className="organization-line"><span className="org-icon">{initials(profile.organizationName).slice(0, 1)}</span><span>{profile.organizationName}</span></div>}
    <div className="identity-meta">{profile.experience.isVisible && profile.experience.label && <span><AutoAwesomeRoundedIcon />{profile.experience.label}</span>}{locationText && <span><LocationOnOutlinedIcon />{locationText}</span>}</div>
    {profile.description && <Typography className="profile-description">{profile.description}</Typography>}
  </section>
}

function ActionPanel({ data, onSave, onUnconfiguredAction }: { data: PublicVCardResponse; onSave: () => void; onUnconfiguredAction: (label: string) => void }) {
  const actions = data.actions.filter((action) => action.placement === 'main').sort((a, b) => a.sortOrder - b.sortOrder)
  const resolveProfileAction = (action: PublicVCardResponse['actions'][number]) => {
    if (action.type === 'book_appointment' && data.profile.templateKey === 'doctor' && data.profile.showCompleteProfile) return { href: `/p/${data.profile.slug}`, icon: getActionIcon(action.icon), internal: true }
    const target = resolveAction(action)
    return target ? { ...target, internal: false } : null
  }
  const shouldRenderAction = (item: { action: PublicVCardResponse['actions'][number]; resolved: ReturnType<typeof resolveProfileAction> }) => Boolean(item.resolved) || item.action.isVisible
  const resolved = actions.map((action) => ({ action, resolved: resolveProfileAction(action) })).filter(shouldRenderAction)
  const mainActions = resolved.slice(0, 2)
  const otherActions = [...resolved.slice(2), ...data.actions.filter((action) => action.placement === 'secondary').sort((a, b) => a.sortOrder - b.sortOrder).map((action) => ({ action, resolved: resolveProfileAction(action) })).filter(shouldRenderAction)]
  const hasCompleteProfile = Boolean(safeExternalUrl(data.profile.fullProfileUrl) || data.profile.showCompleteProfile)
  return <section className="action-panel" aria-label="Contact actions">
    <div className="panel-heading"><div><span className="eyebrow">LET’S CONNECT</span><Typography component="h2">Make a connection</Typography></div><span className="panel-spark">✳</span></div>
    <Button className="save-contact-button" onClick={onSave} startIcon={<ContentCopyRoundedIcon />}>Save contact <span className="button-hint">Add to your address book</span></Button>
    {mainActions.length > 0 && <div className="primary-actions">{mainActions.map(({ action, resolved: target }) => target?.internal
      ? <Button key={action.id} className={`profile-action ${action.priority === 'primary' ? 'profile-action-primary' : ''}`} component={Link} to={target.href} startIcon={target.icon} endIcon={<ArrowForwardIcon />}>{action.label}</Button>
      : target
        ? <Button key={action.id} className={`profile-action ${action.priority === 'primary' ? 'profile-action-primary' : ''}`} component="a" href={target.href} target={target.href.startsWith('tel:') || target.href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer" startIcon={target.icon} endIcon={<ArrowForwardIcon />}>{action.label}</Button>
      : <Button key={action.id} className="profile-action profile-action-primary profile-action-pending" onClick={() => onUnconfiguredAction(action.label)} title="This action has no destination yet" startIcon={getActionIcon(action.type)} endIcon={<ArrowForwardIcon />}>{action.label}</Button>)}</div>}
    {otherActions.length > 0 && <div className="quick-links">{otherActions.map(({ action, resolved: target }) => target?.internal
      ? <Button key={action.id} className="profile-action-secondary" component={Link} to={target.href} startIcon={target.icon}>{action.label}</Button>
      : target
        ? <Button key={action.id} className="profile-action-secondary" component="a" href={target.href} target={target.href.startsWith('tel:') || target.href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer" startIcon={target.icon}>{action.label}</Button>
      : <Button key={action.id} className="profile-action-secondary profile-action-pending" onClick={() => onUnconfiguredAction(action.label)} title="This action has no destination yet" startIcon={getActionIcon(action.type)}>{action.label}</Button>)}</div>}
    {hasCompleteProfile && <Button className="complete-profile-button" component={Link} to={`/p/${data.profile.slug}`} endIcon={<ArrowForwardIcon />}>View complete professional profile</Button>}
  </section>
}

function SocialAndQr({ data, onShare, copied }: { data: PublicVCardResponse; onShare: () => void; copied: boolean }) {
  const [open, setOpen] = useState(false)
  const social = data.links.filter((link) => link.isPublic && ['linkedin', 'instagram', 'facebook', 'youtube', 'other'].includes(link.type) && safeExternalUrl(link.url))
  const canonicalUrl = data.publicUrl
  return <section className="social-section"><div className="social-header"><div><span className="eyebrow">AROUND THE WEB</span><Typography component="h2">Find and share</Typography></div><IconButton className="share-icon-button" onClick={onShare} aria-label={copied ? 'Link copied' : 'Share profile'}><ShareRoundedIcon /></IconButton></div>
    {social.length > 0 && <div className="social-links">{social.map((link) => <a key={link.id} href={safeExternalUrl(link.url) ?? undefined} target="_blank" rel="noreferrer" aria-label={link.label}>{iconForLink(link.type)}<span>{link.label}</span><ArrowForwardIcon className="social-arrow" /></a>)}</div>}
    <button className={`qr-toggle ${open ? 'is-open' : ''}`} type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}><span className="qr-toggle-icon"><QrCode2RoundedIcon /></span><span className="qr-toggle-copy"><strong>Share this profile</strong><small>Scan the QR code to connect</small></span><span className="qr-expand">{open ? '−' : '+'}</span></button>
    {open && <div className="qr-content"><div className="qr-image"><QRCodeSVG value={canonicalUrl} size={128} bgColor="#ffffff" fgColor="#193e32" level="M" /></div><div><Typography className="qr-title">A connection away</Typography><Typography className="qr-description">Open your camera and scan to view this digital profile.</Typography><Button size="small" startIcon={<ContentCopyRoundedIcon />} onClick={onShare}>{copied ? 'Copied' : 'Copy profile link'}</Button></div></div>}
  </section>
}

export function PublicVCardPage({ slug, previewData }: { slug?: string; previewData?: PublicVCardResponse }) {
  const query = usePublicVCard(slug)
  const [toast, setToast] = useState('')
  const [copied, setCopied] = useState(false)
  const data = previewData ?? query.data
  if (!previewData && query.isLoading) return <LoadingState />
  if (!data) return <ErrorState notFound={!query.isError} />

  const downloadVCard = () => {
    const blob = new Blob([createVCard(data)], { type: 'text/vcard;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${data.profile.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vcf`
    document.body.append(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url)
    setToast('Contact saved to your downloads')
  }
  const shareProfile = async () => {
    const url = data.publicUrl
    if (navigator.share) {
      try { await navigator.share({ title: data.profile.displayName, text: `Connect with ${data.profile.displayName}`, url }); return } catch { /* user dismissed share sheet */ }
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); setToast('Profile link copied to clipboard'); window.setTimeout(() => setCopied(false), 2200) }
    catch { setToast(url) }
  }

  return <div className="vcard-app">
    <ProfileHeader onSave={downloadVCard} onShare={shareProfile} copied={copied} />
    <main className="page-container">
      <div className="breadcrumb"><span>Digital identity</span><span className="breadcrumb-slash">/</span><span>{data.profile.displayName}</span></div>
      {/* <div className="profile-banner"><div className="banner-orb banner-orb-one"/><div className="banner-orb banner-orb-two"/><div className="banner-content"><span className="banner-kicker"><span/> A more personal way to connect</span><p>Your next great connection starts here.</p></div><div className="banner-art" aria-hidden="true"><div className="banner-card"><span className="banner-card-logo">S</span><span className="banner-line line-one"/><span className="banner-line line-two"/><span className="banner-chip"/></div><div className="banner-star">✳</div></div></div> */}
      <Card className="profile-card" elevation={0}>
        <div className="profile-top-grid"><Identity data={data}/><ActionPanel data={data} onSave={downloadVCard} onUnconfiguredAction={(label) => setToast(`${label} has no destination yet`)}/></div>
        <div className="profile-lower-grid"><SocialAndQr data={data} onShare={shareProfile} copied={copied}/></div>
      </Card>
      <div className="privacy-note"><LockOutlinedIcon/><span>Shared with care. Only public contact details appear here.</span></div>
      <footer className="page-footer"><a className="footer-brand" href="/"><span className="footer-mark">S</span><span>saasium</span></a><span>Professional connections, made simple.</span><a href="/onboarding">Create your own card <ArrowForwardIcon/></a></footer>
    </main>
    <Snackbar open={Boolean(toast)} autoHideDuration={3200} onClose={() => setToast('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}><Alert onClose={() => setToast('')} severity="success" icon={<CheckRoundedIcon/>} variant="filled">{toast}</Alert></Snackbar>
  </div>
}
