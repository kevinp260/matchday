import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { logout } from '../api/auth'
import { useRefreshSession } from '../hooks/useSession'

export default function AppHeader({ title }: { title: string }) {
  const refreshSession = useRefreshSession()
  const navigate = useNavigate()

  const mutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      refreshSession()
      navigate('/')
    },
  })

  return (
    <div className="page-header">
      <div className="page-header-title">
        <h1>{title}</h1>
      </div>
      <div className="page-header-actions">
        <button
          className="btn btn-ghost"
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
        >
          {mutation.isPending ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    </div>
  )
}
