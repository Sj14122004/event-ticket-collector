import { Navigate, Route, Routes } from 'react-router'
import { RequireAuth } from './components/RequireAuth'
import HomePage from './pages/home/HomePage'
import AuthPage from './pages/auth/AuthPage'
import DashboardPage from './pages/dashboard/DashboardPage'
import AccountPage from './pages/account/AccountPage'

/**
 * Top-level routes. "/" is the home page; successful login or sign-up redirects to "/dashboard",
 * which only logged-in visitors can open (with its pages at "/dashboard/<section>"), as is "/account" (account settings and passkeys).
 */
function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<AuthPage key="login" initialMode="login" />} />
      <Route path="/signup" element={<AuthPage key="signup" initialMode="signup" />} />
      <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
      <Route path="/dashboard/:section" element={<RequireAuth><DashboardPage /></RequireAuth>} />
      <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
