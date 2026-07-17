import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { resetPassword, AuthError } from '../api/auth'
import { usePageTitle } from '../hooks/usePageTitle'

export default function ResetPassword() {
  usePageTitle('Choose a new password')
  const { key } = useParams<{ key: string }>()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [mismatch, setMismatch] = useState(false)

  const mutation = useMutation({ mutationFn: () => resetPassword(key as string, password) })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (password !== confirmPassword) {
      setMismatch(true)
      return
    }
    setMismatch(false)
    mutation.mutate()
  }

  return (
    <div className="auth-shell">
      <div className="card auth-card">
        <h1>Choose a new password</h1>
        {mutation.isSuccess ? (
          <>
            <p>Your password has been changed. Log in with it to continue.</p>
            <Link className="btn btn-primary btn-block" to="/">
              Go to log in
            </Link>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label className="label" htmlFor="reset-password">
                New password
              </label>
              <input
                id="reset-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="reset-confirm">
                Confirm new password
              </label>
              <input
                id="reset-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            {mismatch && <p className="error-text">Passwords don't match.</p>}
            {mutation.isError && (
              <p className="error-text">
                {mutation.error instanceof AuthError
                  ? mutation.error.errors.map((err) => err.message).join(' ')
                  : 'Something went wrong.'}{' '}
                The link may have expired — <Link to="/forgot-password">request a new one</Link>.
              </p>
            )}
            <button
              className="btn btn-primary btn-block"
              type="submit"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? 'Saving…' : 'Set new password'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
