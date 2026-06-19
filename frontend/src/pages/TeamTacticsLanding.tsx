import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router-dom'
import { listEvents } from '../api/events'

export default function TeamTacticsLanding() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string

  const nextEventsQuery = useQuery({
    queryKey: ['events', teamId, 'upcoming'],
    queryFn: () => listEvents(teamId, { when: 'upcoming' }),
  })

  if (nextEventsQuery.isLoading) {
    return <p>Loading…</p>
  }

  const nextEvent = nextEventsQuery.data?.[0]
  if (nextEvent) {
    return <Navigate to={`/teams/${teamId}/schedule/${nextEvent.id}/tactics`} replace />
  }

  return (
    <div className="card">
      <p style={{ margin: 0 }}>No upcoming event to plan for yet.</p>
    </div>
  )
}
