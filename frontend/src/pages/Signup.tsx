import { useState, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { signup, AuthError } from '../api/auth'

interface SignupProps {
  onSignedUp: () => void
  onSwitchToLogin: () => void
  intro?: string
  children?: ReactNode
}

export default function Signup({ onSignedUp, onSwitchToLogin, intro, children }: SignupProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [mismatch, setMismatch] = useState(false)

  const mutation = useMutation({
    mutationFn: () => signup(email, password),
    onSuccess: onSignedUp,
  })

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
        <h1>Create your account</h1>
        <p>{intro ?? "Set a password — you'll use your email to log in next time."}</p>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label className="label" htmlFor="signup-email">
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="signup-password">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="signup-confirm">
              Confirm password
            </label>
            <input
              id="signup-confirm"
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
                : 'Something went wrong.'}
            </p>
          )}
          <button className="btn btn-primary btn-block" type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Creating account…' : 'Create account'}
          </button>
        </form>
        {children}
        <p className="auth-switch">
          Already have an account?{' '}
          <button className="btn btn-ghost" type="button" onClick={onSwitchToLogin}>
            Log in
          </button>
        </p>
      </div>
    </div>
  )
}
