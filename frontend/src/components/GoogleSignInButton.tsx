import { useEffect, useRef, useState } from 'react'
import { loginWithGoogle, AuthError } from '../api/auth'

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: { credential: string }) => void
          }) => void
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
        }
      }
    }
  }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client'
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)
  if (existing) {
    return new Promise((resolve) => existing.addEventListener('load', () => resolve()))
  }
  return new Promise((resolve) => {
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    document.head.appendChild(script)
  })
}

interface GoogleSignInButtonProps {
  onSignedIn: () => void
}

export default function GoogleSignInButton({ onSignedIn }: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onCredentialRef = useRef<(idToken: string) => void>(() => {})
  const [error, setError] = useState<string | null>(null)

  // Re-assigned every render (not during render itself) so the GIS callback
  // -- registered once below -- always invokes the latest onSignedIn/state
  // setters without re-initializing the button on every prop change.
  useEffect(() => {
    onCredentialRef.current = async (idToken: string) => {
      setError(null)
      try {
        await loginWithGoogle(idToken)
        onSignedIn()
      } catch (err) {
        if (!(err instanceof AuthError)) {
          setError('Something went wrong.')
        } else if (err.errors.length > 0) {
          setError(err.errors.map((e) => e.message).join(' '))
        } else {
          setError(err.message)
        }
      }
    }
  })

  useEffect(() => {
    if (!CLIENT_ID || !containerRef.current) return
    let cancelled = false
    loadGisScript().then(() => {
      if (cancelled || !containerRef.current || !window.google) return
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: (response) => onCredentialRef.current(response.credential),
      })
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 332,
      })
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!CLIENT_ID) return null

  return (
    <div className="google-signin">
      <div className="auth-divider">
        <span>or</span>
      </div>
      <div ref={containerRef} className="google-btn-container" />
      {error && <p className="error-text">{error}</p>}
    </div>
  )
}
