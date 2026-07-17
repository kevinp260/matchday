import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import { createTeam, listTeams } from '../api/teams'
import { usePageTitle } from '../hooks/usePageTitle'

export default function TeamsList() {
  usePageTitle('My Teams')
  const queryClient = useQueryClient()
  const [name, setName] = useState('')

  const teamsQuery = useQuery({ queryKey: ['teams'], queryFn: listTeams })

  const createMutation = useMutation({
    mutationFn: () => createTeam(name.trim()),
    onSuccess: () => {
      setName('')
      queryClient.invalidateQueries({ queryKey: ['teams'] })
    },
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (name.trim()) createMutation.mutate()
  }

  return (
    <div className="page-shell">
      <AppHeader title="My Teams" />

      <div className="card" style={{ margin: '16px 0' }}>
        <form onSubmit={handleSubmit} className="inline-form">
          <input
            type="text"
            placeholder="Team name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="btn btn-primary"
            type="submit"
            disabled={createMutation.isPending || !name.trim()}
          >
            Create
          </button>
        </form>
        {createMutation.isError && <p className="error-text">Couldn't create that team.</p>}
      </div>

      {teamsQuery.isLoading && <p className="inset">Loading…</p>}
      {teamsQuery.data?.length === 0 && <p className="inset">No teams yet — create one above.</p>}
      <div className="list-stack">
        {teamsQuery.data?.map((team) => (
          <Link key={team.id} to={`/teams/${team.id}`} className="row">
            <span className="grow t1">{team.name}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
