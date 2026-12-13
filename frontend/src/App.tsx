import { Navigate, Route, Routes } from 'react-router'
import HomePage from './pages/home/HomePage'
import AuthPage from './pages/auth/AuthPage'

/** Top-level routes. "/" is the home page; successful login or sign-up redirects there. */
function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<AuthPage key="login" initialMode="login" />} />
      <Route path="/signup" element={<AuthPage key="signup" initialMode="signup" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
