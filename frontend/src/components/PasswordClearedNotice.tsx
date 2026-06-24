import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { consumePasswordClearedNotice } from '../api/auth'

export default function PasswordClearedNotice() {
  const [dismissed, setDismissed] = useState(false)
  const { data: shouldShow } = useQuery({
    queryKey: ['password-cleared-notice'],
    queryFn: consumePasswordClearedNotice,
    staleTime: Infinity,
  })

  if (!shouldShow || dismissed) return null

  return (
    <div className="notice-banner">
      <p>
        For security, your password was cleared because you signed in with Google using an
        account that already existed. You can still sign in with Google, or set a new password
        from Settings.
      </p>
      <button className="btn btn-ghost" type="button" onClick={() => setDismissed(true)}>
        Dismiss
      </button>
    </div>
  )
}
