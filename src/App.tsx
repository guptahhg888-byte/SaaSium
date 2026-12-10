import { useEffect } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { PublicVCardPage } from './features/public-vcard/pages/PublicVCardPage'
import { OnboardingPage } from './features/onboarding/pages/OnboardingPage'
import { PublishSuccessPage } from './features/onboarding/pages/PublishSuccessPage'
import { LoginPage } from './features/onboarding/pages/LoginPage'
import { LandingPage } from './features/landing/LandingPage'
import { CompleteProfilePage } from './features/complete-profile/pages/CompleteProfilePage'
import { OwnerDashboardPage } from './features/owner/OwnerDashboardPage'
import { WalletPage } from './features/owner/WalletPage'
import { AdminBusinessTypesPage } from './features/admin/AdminBusinessTypesPage'

function ProfileRoute() {
  const { slug } = useParams()
  return <PublicVCardPage slug={slug} />
}

function ProfileEditorRoute() {
  const { profileId } = useParams()
  useEffect(() => { window.scrollTo(0, 0) }, [profileId])
  return <OnboardingPage />
}

export default function App() {
  return <Routes><Route path="/" element={<LandingPage />} /><Route path="/v/:slug" element={<ProfileRoute />} /><Route path="/p/:shortUrl" element={<CompleteProfilePage />} /><Route path="/register" element={<Navigate to="/login" replace />} /><Route path="/login" element={<LoginPage />} /><Route path="/dashboard" element={<OwnerDashboardPage />} /><Route path="/admin/business-types" element={<AdminBusinessTypesPage />} /><Route path="/wallet" element={<WalletPage />} /><Route path="/onboarding" element={<OnboardingPage />} /><Route path="/profiles/:profileId/edit" element={<ProfileEditorRoute />} /><Route path="/onboarding/success/:profileId" element={<PublishSuccessPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes>
}
