import { Navigate, Route, Routes } from 'react-router'
import { RedirectIfSignedIn } from './components/RedirectIfSignedIn'
import { RequireAuth } from './components/RequireAuth'
import HomePage from './pages/home/HomePage'
import AuthPage from './pages/auth/AuthPage'
import DashboardPage from './pages/dashboard/DashboardPage'
import AccountPage from './pages/account/AccountPage'

/**
 * Top-level routes. "/" is the home page; successful login or sign-up redirects to "/dashboard/discover",
 * which only logged-in visitors can open (with its pages at "/dashboard/<section>"), as is "/account" (account settings and passkeys).
 */
function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<RedirectIfSignedIn><AuthPage key="login" initialMode="login" /></RedirectIfSignedIn>} />
      <Route path="/signup" element={<RedirectIfSignedIn><AuthPage key="signup" initialMode="signup" /></RedirectIfSignedIn>} />
      <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
      <Route path="/dashboard/:section" element={<RequireAuth><DashboardPage /></RequireAuth>} />
      <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
