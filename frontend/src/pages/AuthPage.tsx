import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useRefreshSession, useSession } from '../hooks/useSession'
import { usePageTitle } from '../hooks/usePageTitle'
import GoogleSignInButton from '../components/GoogleSignInButton'
import Login from './Login'
import Signup from './Signup'

export default function AuthPage() {
  const session = useSession()
  const refreshSession = useRefreshSession()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  usePageTitle(mode === 'login' ? 'Log in' : 'Create account')

  if (session.isLoading) {
    return <div className="auth-shell">Loading…</div>
  }
  if (session.data) {
    return <Navigate to="/teams" replace />
  }

  return mode === 'login' ? (
    <Login onLoggedIn={refreshSession} onSwitchToSignup={() => setMode('signup')}>
      <GoogleSignInButton onSignedIn={refreshSession} />
    </Login>
  ) : (
    <Signup onSignedUp={refreshSession} onSwitchToLogin={() => setMode('login')}>
      <GoogleSignInButton onSignedIn={refreshSession} />
    </Signup>
  )
}
