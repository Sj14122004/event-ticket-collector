import { Navigate, Route, Routes } from 'react-router'
import HomePage from './pages/home/HomePage'
import AuthPage from './pages/auth/AuthPage'
import DashboardPage from './pages/dashboard/DashboardPage'

/** Top-level routes. "/" is the home page; successful login or sign-up redirects to "/dashboard". */
function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<AuthPage key="login" initialMode="login" />} />
      <Route path="/signup" element={<AuthPage key="signup" initialMode="signup" />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
