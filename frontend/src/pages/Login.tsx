import { useState, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { login, AuthError } from '../api/auth'

interface LoginProps {
  onLoggedIn: () => void
  onSwitchToSignup: () => void
  intro?: string
  children?: ReactNode
}

export default function Login({ onLoggedIn, onSwitchToSignup, intro, children }: LoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const mutation = useMutation({
    mutationFn: () => login(email, password),
    onSuccess: onLoggedIn,
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    mutation.mutate()
  }

  return (
    <div className="auth-shell">
      <div className="card auth-card">
        <h1>Log in</h1>
        <p>{intro ?? 'Welcome back — enter your details to continue.'}</p>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label className="label" htmlFor="login-email">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
          <button className="btn btn-primary btn-block" type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Logging in…' : 'Log in'}
          </button>
          <p className="auth-switch" style={{ marginTop: 10 }}>
            <Link to="/forgot-password">Forgot your password?</Link>
          </p>
        </form>
        {children}
        <p className="auth-switch">
          New here?{' '}
          <button className="btn btn-ghost" type="button" onClick={onSwitchToSignup}>
            Create an account
          </button>
        </p>
      </div>
    </div>
  )
}
