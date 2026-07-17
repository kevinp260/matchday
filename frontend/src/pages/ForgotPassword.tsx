import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { requestPasswordReset, AuthError } from '../api/auth'
import { usePageTitle } from '../hooks/usePageTitle'

export default function ForgotPassword() {
  usePageTitle('Reset password')
  const [email, setEmail] = useState('')

  const mutation = useMutation({ mutationFn: () => requestPasswordReset(email) })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    mutation.mutate()
  }

  return (
    <div className="auth-shell">
      <div className="card auth-card">
        <h1>Reset your password</h1>
        {mutation.isSuccess ? (
          <>
            <p>
              If an account exists for <strong>{email}</strong>, a reset link is on its way.
              Check your inbox and follow the link.
            </p>
            <Link className="btn btn-ghost" to="/">
              Back to log in
            </Link>
          </>
        ) : (
          <>
            <p>Enter your email and we'll send you a link to set a new password.</p>
            <form onSubmit={handleSubmit}>
              <div className="field">
                <label className="label" htmlFor="forgot-email">
                  Email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {mutation.isError && (
                <p className="error-text">
                  {mutation.error instanceof AuthError
                    ? mutation.error.errors.map((err) => err.message).join(' ')
                    : 'Something went wrong.'}
                </p>
              )}
              <button
                className="btn btn-primary btn-block"
                type="submit"
                disabled={mutation.isPending}
              >
                {mutation.isPending ? 'Sending…' : 'Send reset link'}
              </button>
            </form>
            <p className="auth-switch">
              Remembered it? <Link to="/">Back to log in</Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
