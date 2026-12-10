import { useState } from 'react'
import { Alert, Button, Card, TextField, Typography } from '@mui/material'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, apiRequest } from '../../../shared/services/apiClient'

const fieldProps = { fullWidth: true, size: 'small' as const, margin: 'dense' as const }

export function LoginPage() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  return <main className="registration-page"><Card className="registration-card auth-card"><Link className="brand" to="/" aria-label="SaaSium home"><span className="brand-mark">S</span>saasium</Link><span className="auth-eyebrow">WELCOME BACK</span><Typography variant="h4">Sign in to SaaSium</Typography><Typography className="auth-description" color="text.secondary">Manage your professional profile and wallet.</Typography><form className="auth-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); setSubmitting(true); setError(''); void apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email: String(data.get('email')), password: String(data.get('password')) }) }).then(() => navigate('/dashboard')).catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : 'Could not sign in. Check the API connection and try again.')).finally(() => setSubmitting(false)) }}><TextField required type="email" name="email" label="Email address" autoComplete="email" {...fieldProps}/><TextField required type="password" name="password" label="Password" autoComplete="current-password" {...fieldProps}/>{error && <Alert severity="error">{error}</Alert>}<Button type="submit" variant="contained" fullWidth disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</Button><Typography className="registration-foot">Accounts are provisioned by your SaaSium administrator. <Link to="/">Back to SaaSium</Link></Typography></form></Card></main>
}
