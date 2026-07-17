import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { getTeamByCode, joinTeamByCode } from '../api/teams'
import { useRefreshSession, useSession } from '../hooks/useSession'
import { usePageTitle } from '../hooks/usePageTitle'
import GoogleSignInButton from '../components/GoogleSignInButton'
import Login from './Login'
import Signup from './Signup'

export default function JoinTeam() {
  const { code } = useParams<{ code: string }>()
  const joinCode = code as string
  const session = useSession()
  const refreshSession = useRefreshSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<'login' | 'signup'>('signup')

  const resolveQuery = useQuery({
    queryKey: ['team-by-code', joinCode],
    queryFn: () => getTeamByCode(joinCode),
    retry: false,
  })
  usePageTitle(resolveQuery.data ? `Join ${resolveQuery.data.name}` : 'Join a team')

  const joinMutation = useMutation({
    mutationFn: () => joinTeamByCode(joinCode),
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
          <h1>Code not found</h1>
          <p>This code doesn't match a team. Double check it and ask whoever shared it.</p>
        </div>
      </div>
    )
  }

  const teamName = resolveQuery.data.name

  if (!session.data) {
    return mode === 'signup' ? (
      <Signup
        onSignedUp={refreshSession}
        onSwitchToLogin={() => setMode('login')}
        intro={`Create an account to join ${teamName}.`}
      >
        <GoogleSignInButton onSignedIn={refreshSession} />
      </Signup>
    ) : (
      <Login
        onLoggedIn={refreshSession}
        onSwitchToSignup={() => setMode('signup')}
        intro={`Log in to join ${teamName}.`}
      >
        <GoogleSignInButton onSignedIn={refreshSession} />
      </Login>
    )
  }

  return (
    <div className="auth-shell">
      <div className="card auth-card">
        <h1>Join {teamName}</h1>
        <p>You're signed in as {session.data.email}.</p>
        {joinMutation.isError && (
          <p className="error-text">Something went wrong joining this team.</p>
        )}
        <button
          className="btn btn-primary btn-block"
          type="button"
          onClick={() => joinMutation.mutate()}
          disabled={joinMutation.isPending}
        >
          {joinMutation.isPending ? 'Joining…' : `Join ${teamName}`}
        </button>
      </div>
    </div>
  )
}
