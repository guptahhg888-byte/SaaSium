import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, CircularProgress, MenuItem, TextField, Typography } from '@mui/material'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError, apiRequest } from '../../shared/services/apiClient'
import './owner.css'

interface WalletSummary { walletAccountId: string; currency: string; status: string; pendingAmount: number; availableAmount: number; processingAmount: number; withdrawnAmount: number; totalNetEarnings: number; canWithdraw: boolean; minimumWithdrawalAmount: number; maximumWithdrawalAmount: number; hasVerifiedPayoutAccount: boolean }
interface PayoutAccount { id: string; accountType: 'bank' | 'upi'; accountHolderName: string; accountLast4: string | null; verificationStatus: string; providerAccountReady: boolean; isPrimary: boolean }
interface Withdrawal { id: string; amount: number; currency: string; status: string; requestedAt: string }
interface WithdrawalHistory { items: Withdrawal[] }
const money = (paise: number, currency: string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(paise / 100)

export function WalletPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const targetOwnerId = searchParams.get('ownerId')
  const requestedProfileId = searchParams.get('profileId')
  const isAdminView = Boolean(targetOwnerId)
  const basePath = useMemo(() => isAdminView ? `/wallet/admin/${targetOwnerId}` : '/wallet', [isAdminView, targetOwnerId])
  const [profileId, setProfileId] = useState(requestedProfileId ?? '')
  const [summary, setSummary] = useState<WalletSummary | null>(null)
  const [accounts, setAccounts] = useState<PayoutAccount[]>([])
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [accountType, setAccountType] = useState<'bank' | 'upi'>('bank')
  const [accountHolderName, setAccountHolderName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [ifsc, setIfsc] = useState('')
  const [upiId, setUpiId] = useState('')
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [withdrawalAmount, setWithdrawalAmount] = useState('')

  useEffect(() => {
    if (requestedProfileId) { setProfileId(requestedProfileId); return }
    if (isAdminView) return
    let active = true
    void apiRequest<Array<{ id: string; walletAccess: boolean }>>('/profiles').then((profiles) => {
      if (active) setProfileId(profiles.find((profile) => profile.walletAccess)?.id ?? '')
    }).catch(() => undefined)
    return () => { active = false }
  }, [isAdminView, requestedProfileId])

  const refresh = useCallback(async () => {
    const accountPath = `${basePath}/payout-account${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ''}`
    const withdrawalPath = isAdminView ? `${basePath}/withdrawals` : `${basePath}/withdrawals`
    const [wallet, payoutAccounts, history] = await Promise.all([
      apiRequest<WalletSummary>(basePath),
      apiRequest<PayoutAccount[]>(accountPath),
      apiRequest<WithdrawalHistory>(withdrawalPath),
    ])
    setSummary(wallet)
    setAccounts(payoutAccounts)
    setWithdrawals(history.items)
    setSelectedAccountId((current) => current || payoutAccounts.find((item) => item.isPrimary && (item.verificationStatus === 'verified' || (item.verificationStatus === 'pending' && !item.providerAccountReady)))?.id || '')
  }, [basePath, profileId])

  useEffect(() => {
    let active = true
    void refresh().catch((reason: unknown) => {
      if (!active) return
      if (reason instanceof ApiError && reason.status === 401) navigate('/login', { replace: true })
      else setError(reason instanceof ApiError ? reason.message : 'Could not load the wallet.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [navigate, refresh])

  const addPayoutAccount = async () => {
    setSaving(true); setError(''); setNotice('')
    try {
      if (!profileId) throw new Error('A booking-enabled profile is required to save payout details.')
      const body = accountType === 'bank'
        ? { profileId, accountType, accountHolderName, accountNumber: accountNumber.replaceAll(' ', ''), ifsc: ifsc.trim().toUpperCase() }
        : { profileId, accountType, accountHolderName, upiId: upiId.trim().toLowerCase() }
      const created = await apiRequest<PayoutAccount>(`${basePath}/payout-account`, { method: 'POST', body: JSON.stringify(body) })
      setAccounts((current) => [created, ...current.map((item) => ({ ...item, isPrimary: false }))])
      setSelectedAccountId(created.id)
      setAccountNumber(''); setIfsc(''); setUpiId('')
      setNotice('Payout details saved securely. Only masked account details are shown here.')
      await refresh()
    } catch (reason) { setError(reason instanceof ApiError ? reason.message : 'Could not save payout details.') }
    finally { setSaving(false) }
  }

  const requestPayout = async () => {
    if (!summary || !selectedAccountId) return
    const amountPaise = Math.round(Number(withdrawalAmount) * 100)
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 1) { setError('Enter a valid amount in rupees.'); return }
    setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest<Withdrawal>(`${basePath}/withdrawals`, {
        method: 'POST',
        headers: { 'Idempotency-Key': globalThis.crypto.randomUUID() },
        body: JSON.stringify({ amountPaise, payoutAccountId: selectedAccountId }),
      })
      setNotice(isAdminView ? 'Payout submitted from the configured SaaSium payout account.' : 'Withdrawal request submitted.')
      setWithdrawalAmount('')
      await refresh()
    } catch (reason) { setError(reason instanceof ApiError ? reason.message : 'Could not submit the withdrawal.') }
    finally { setSaving(false) }
  }

  const eligibleAccounts = accounts.filter((item) => item.verificationStatus === 'verified' || (item.verificationStatus === 'pending' && !item.providerAccountReady))
  const selectedAccount = accounts.find((item) => item.id === selectedAccountId)
  const withdrawEnabled = Boolean(summary?.canWithdraw && selectedAccount && (selectedAccount.verificationStatus === 'verified' || (selectedAccount.verificationStatus === 'pending' && !selectedAccount.providerAccountReady)))

  return <main className="owner-page"><header className="owner-header"><Link className="owner-brand" to="/dashboard"><span>S</span>SaaSium</Link><Button component={Link} to="/dashboard">Back to profiles</Button></header><section className="owner-content"><div className="owner-heading"><div><span className="owner-kicker">{isAdminView ? 'ADMIN · PAYOUT REVIEW' : 'PRIVATE · OWNER VIEW'}</span><Typography variant="h1">Wallet</Typography><p>{isAdminView ? 'Review available funds and process a payout to this user’s verified account.' : 'Booking earnings, payout details and withdrawals.'}</p></div></div>{loading && <div className="owner-loading"><CircularProgress size={28}/></div>}{error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}{notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}{summary && <>
    <div className="wallet-balance-card"><span>Available to withdraw</span><strong>{money(summary.availableAmount, summary.currency)}</strong><small>{summary.canWithdraw ? 'Payouts are available' : `Minimum withdrawal: ${money(summary.minimumWithdrawalAmount, summary.currency)} · Payout provider must be enabled and account verified`}</small></div>
    <div className="wallet-stat-grid">{[['Pending', summary.pendingAmount], ['Processing', summary.processingAmount], ['Withdrawn', summary.withdrawnAmount], ['Total net earnings', summary.totalNetEarnings]].map(([label, amount]) => <Card className="wallet-stat" key={String(label)}><span>{label}</span><strong>{money(Number(amount), summary.currency)}</strong></Card>)}</div>
    <Card className="wallet-panel"><Typography variant="h6">Payout account</Typography><p className="wallet-help">Bank details are encrypted when saved. We only display the account holder and masked account number.</p>{accounts.length > 0 && <div className="wallet-account-list">{accounts.map((account) => <div className="wallet-account-row" key={account.id}><span>{account.accountHolderName} · {account.accountType === 'bank' ? `•••• ${account.accountLast4 ?? '----'}` : 'UPI payout account'}</span><small>{account.verificationStatus}{account.isPrimary ? ' · Primary' : ''}</small></div>)}</div>}{!isAdminView && <div className="wallet-payout-form"><TextField select size="small" label="Account type" value={accountType} onChange={(event) => setAccountType(event.target.value as 'bank' | 'upi')}><MenuItem value="bank">Bank account</MenuItem><MenuItem value="upi">UPI</MenuItem></TextField><TextField size="small" label="Account holder name" value={accountHolderName} onChange={(event) => setAccountHolderName(event.target.value)} autoComplete="name"/>{accountType === 'bank' ? <><TextField size="small" label="Bank account number" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} autoComplete="off"/><TextField size="small" label="IFSC" value={ifsc} onChange={(event) => setIfsc(event.target.value.toUpperCase())} autoComplete="off"/></> : <TextField size="small" label="UPI ID" value={upiId} onChange={(event) => setUpiId(event.target.value)} autoComplete="off"/>}<Button variant="outlined" disabled={saving || !accountHolderName || (accountType === 'bank' ? !accountNumber || !ifsc : !upiId)} onClick={() => void addPayoutAccount()}>{saving ? 'Saving…' : 'Save payout details'}</Button></div>}</Card>
    <Card className="wallet-panel"><Typography variant="h6">{isAdminView ? 'Send payout' : 'Withdraw funds'}</Typography><p className="wallet-help">{isAdminView ? 'This submits a real payout from the configured company payout account. Confirm the recipient and amount before submitting.' : 'Withdrawals are sent from the configured SaaSium payout account to your verified account.'}</p><div className="wallet-withdraw-form"><TextField size="small" type="number" label="Amount (₹)" value={withdrawalAmount} onChange={(event) => setWithdrawalAmount(event.target.value)} slotProps={{ htmlInput: { min: summary.minimumWithdrawalAmount / 100, max: Math.min(summary.maximumWithdrawalAmount, summary.availableAmount) / 100, step: '0.01' } }}/><TextField select size="small" label="Eligible payout account" value={selectedAccountId} onChange={(event) => setSelectedAccountId(event.target.value)} disabled={!eligibleAccounts.length}>{eligibleAccounts.map((account) => <MenuItem key={account.id} value={account.id}>{account.accountHolderName} · {account.accountType === 'bank' ? `•••• ${account.accountLast4 ?? '----'}` : 'UPI'}{account.verificationStatus === 'pending' ? ' · setup will complete during payout' : ''}</MenuItem>)}</TextField><Button variant="contained" disabled={saving || !withdrawEnabled || !withdrawalAmount || !selectedAccountId} onClick={() => void requestPayout()}>{saving ? 'Processing…' : isAdminView ? 'Process withdrawal' : 'Withdraw'}</Button></div>{!summary.canWithdraw && <small className="wallet-disabled-note">Withdrawals are unavailable until the wallet meets the minimum, payout details are saved, and the payout provider is enabled.</small>}</Card>
    <Card className="wallet-panel"><Typography variant="h6">Withdrawal history</Typography>{withdrawals.length === 0 ? <p className="wallet-help">No withdrawals yet.</p> : <div className="wallet-account-list">{withdrawals.map((withdrawal) => <div className="wallet-account-row" key={withdrawal.id}><span>{money(withdrawal.amount, withdrawal.currency)} · {withdrawal.status}</span><small>{new Date(withdrawal.requestedAt).toLocaleString()}</small></div>)}</div>}</Card>
    <Card className="wallet-note"><Typography variant="h6">Earnings release after payment verification</Typography><p>Booking creation alone does not add funds. Earnings appear after the payment provider confirms capture and settlement eligibility.</p></Card>
  </>}</section></main>
}
