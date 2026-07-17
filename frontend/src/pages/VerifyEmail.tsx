import { useMutation } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { verifyEmail, AuthError } from '../api/auth'
import { usePageTitle } from '../hooks/usePageTitle'

export default function VerifyEmail() {
  usePageTitle('Verify email')
  const { key } = useParams<{ key: string }>()

  // Deliberately click-to-confirm rather than firing on mount: mail scanners
  // prefetch links, and a consumed key would make the real visit fail.
  const mutation = useMutation({ mutationFn: () => verifyEmail(key as string) })

  return (
    <div className="auth-shell">
      <div className="card auth-card">
        <h1>Verify your email</h1>
        {mutation.isSuccess ? (
          <>
            <p>Your email address is confirmed.</p>
            <Link className="btn btn-primary btn-block" to="/">
              Continue to Matchday
            </Link>
          </>
        ) : (
          <>
            <p>Confirm this is your email address to finish setting up your account.</p>
            {mutation.isError && (
              <p className="error-text">
                {mutation.error instanceof AuthError
                  ? mutation.error.errors.map((err) => err.message).join(' ')
                  : 'Something went wrong.'}{' '}
                The link may have expired or already been used.
              </p>
            )}
            <button
              className="btn btn-primary btn-block"
              type="button"
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending}
            >
              {mutation.isPending ? 'Verifying…' : 'Verify email'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
