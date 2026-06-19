import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { acceptInvite, resolveInvite } from '../api/teams'
import { useRefreshSession, useSession } from '../hooks/useSession'
import Login from './Login'
import Signup from './Signup'

export default function JoinInvite() {
  const { token } = useParams<{ token: string }>()
  const inviteToken = token as string
  const session = useSession()
  const refreshSession = useRefreshSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<'login' | 'signup'>('signup')

  const resolveQuery = useQuery({
    queryKey: ['invite-resolve', inviteToken],
    queryFn: () => resolveInvite(inviteToken),
    retry: false,
  })

  const acceptMutation = useMutation({
    mutationFn: () => acceptInvite(inviteToken),
    onSuccess: (membership) => {
      queryClient.invalidateQueries({ queryKey: ['members', membership.team] })
      navigate(`/teams/${membership.team}`)
    },
  })

  if (resolveQuery.isLoading || session.isLoading) {
    return <div className="auth-shell">Loading…</div>
  }

  if (resolveQuery.isError || !resolveQuery.data) {
    return (
      <div className="auth-shell">
        <div className="card auth-card">
          <h1>Invite not found</h1>
          <p>This invite link doesn't exist. Ask whoever sent it for a fresh one.</p>
        </div>
      </div>
    )
  }

  const teamName = resolveQuery.data.team.name

  if (!resolveQuery.data.valid) {
    return (
      <div className="auth-shell">
        <div className="card auth-card">
          <h1>Invite no longer active</h1>
          <p>This invite to {teamName} has expired or been revoked. Ask for a fresh link.</p>
        </div>
      </div>
    )
  }

  if (!session.data) {
    return mode === 'signup' ? (
      <Signup
        onSignedUp={refreshSession}
        onSwitchToLogin={() => setMode('login')}
        intro={`Create an account to join ${teamName}.`}
      />
    ) : (
      <Login
        onLoggedIn={refreshSession}
        onSwitchToSignup={() => setMode('signup')}
        intro={`Log in to join ${teamName}.`}
      />
    )
  }

  return (
    <div className="auth-shell">
      <div className="card auth-card">
        <h1>Join {teamName}</h1>
        <p>You're signed in as {session.data.email}.</p>
        {acceptMutation.isError && (
          <p className="error-text">Something went wrong joining this team.</p>
        )}
        <button
          className="btn btn-primary btn-block"
          type="button"
          onClick={() => acceptMutation.mutate()}
          disabled={acceptMutation.isPending}
        >
          {acceptMutation.isPending ? 'Joining…' : `Join ${teamName}`}
        </button>
      </div>
    </div>
  )
}
