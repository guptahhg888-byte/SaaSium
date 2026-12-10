import { useEffect, useState } from 'react'
import { Alert, Button, Card, CircularProgress, FormControlLabel, Switch, Typography } from '@mui/material'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, apiRequest } from '../../shared/services/apiClient'
import './admin.css'

interface BusinessTypeEntitlement {
  id: string
  key: string
  label: string
  entityType: 'person' | 'business'
  parentId: string | null
  templateKey: string
  walletAccess: boolean
  cmsAccess: boolean
  isActive: boolean
}

export function AdminBusinessTypesPage() {
  const navigate = useNavigate()
  const [types, setTypes] = useState<BusinessTypeEntitlement[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    void apiRequest<BusinessTypeEntitlement[]>('/business-types/admin').then((data) => {
      if (active) setTypes(data)
    }).catch((reason: unknown) => {
      if (!active) return
      if (reason instanceof ApiError && reason.status === 401) navigate('/login', { replace: true })
      else setError(reason instanceof ApiError && reason.status === 403 ? 'This account does not have administrator access.' : reason instanceof ApiError ? reason.message : 'Could not load profession access settings.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [navigate])

  const updateFlag = (id: string, flag: 'walletAccess' | 'cmsAccess', value: boolean) => {
    setTypes((current) => current.map((item) => item.id === id ? { ...item, [flag]: value } : item))
    setError('')
    setNotice('')
  }

  const save = async (item: BusinessTypeEntitlement) => {
    setSavingId(item.id)
    setError('')
    setNotice('')
    try {
      const updated = await apiRequest<Pick<BusinessTypeEntitlement, 'id' | 'key' | 'walletAccess' | 'cmsAccess'>>(`/business-types/admin/${item.id}/features`, {
        method: 'PATCH',
        body: JSON.stringify({ walletAccess: item.walletAccess, cmsAccess: item.cmsAccess }),
      })
      setTypes((current) => current.map((type) => type.id === item.id ? { ...type, ...updated } : type))
      setNotice(`${item.label} access settings saved.`)
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Could not save these access settings.')
    } finally {
      setSavingId('')
    }
  }

  return <main className="owner-page"><header className="owner-header"><Link className="owner-brand" to="/dashboard"><span>S</span>SaaSium</Link><Button component={Link} to="/dashboard">Back to profiles</Button></header><section className="owner-content"><div className="owner-heading admin-heading"><div><span className="owner-kicker">ADMINISTRATION</span><Typography variant="h1">Profession access</Typography><p>Choose which profile types can use Wallet and manage their content.</p></div></div><Alert severity="info" className="admin-hint">Wallet access also requires the profile type to have the Book Appointment action enabled.</Alert>{error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}{notice && <Alert severity="success" sx={{ mt: 2 }}>{notice}</Alert>}{loading ? <div className="owner-loading"><CircularProgress size={28}/></div> : <div className="admin-type-list">{types.map((item) => <Card className="admin-type-card" key={item.id}><div className="admin-type-copy"><Typography variant="h6">{item.label}</Typography><span>{item.entityType === 'person' ? 'Individual profession' : 'Business type'}{!item.isActive ? ' · Inactive' : ''}</span></div><div className="admin-type-controls"><FormControlLabel control={<Switch checked={item.walletAccess} onChange={(event) => updateFlag(item.id, 'walletAccess', event.target.checked)} />} label="Wallet access"/><FormControlLabel control={<Switch checked={item.cmsAccess} onChange={(event) => updateFlag(item.id, 'cmsAccess', event.target.checked)} />} label="CMS access"/><Button variant="contained" disabled={savingId === item.id} onClick={() => void save(item)}>{savingId === item.id ? 'Saving…' : 'Save'}</Button></div></Card>)}{types.length === 0 && <Card className="owner-empty">No profession types are configured yet.</Card>}</div>}</section></main>
}
