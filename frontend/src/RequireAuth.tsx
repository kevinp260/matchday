import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useSession } from './hooks/useSession'
import PasswordClearedNotice from './components/PasswordClearedNotice'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession()

  if (session.isLoading) {
    return <div className="auth-shell">Loading…</div>
  }
  if (!session.data) {
    return <Navigate to="/" replace />
  }
  return (
    <>
      <PasswordClearedNotice />
      {children}
    </>
  )
}
