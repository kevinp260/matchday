import { Link } from 'react-router-dom'
import { usePageTitle } from '../hooks/usePageTitle'

export default function NotFound() {
  usePageTitle('Page not found')
  return (
    <div className="auth-shell">
      <div className="card auth-card">
        <h1>Page not found</h1>
        <p>That link doesn't go anywhere — it may be old, or the address has a typo.</p>
        <Link className="btn btn-primary" to="/">
          Back to Matchday
        </Link>
      </div>
    </div>
  )
}
