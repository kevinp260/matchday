import { useState } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { listMembers } from '../api/teams'
import { bulkRate, getMemberRatings, type BulkRatingItem } from '../api/ratings'

export default function RateSquad() {
  const { id, eventId } = useParams<{ id: string; eventId: string }>()
  const teamId = id as string
  const queryClient = useQueryClient()
  const [values, setValues] = useState<Record<string, string>>({})

  const membersQuery = useQuery({
    queryKey: ['members', teamId],
    queryFn: () => listMembers(teamId),
  })
  const members = membersQuery.data ?? []

  const ratingQueries = useQueries({
    queries: members.map((m) => ({
      queryKey: ['ratings', m.id, eventId],
      queryFn: () => getMemberRatings(m.id, eventId as string),
    })),
  })

  function valueFor(membershipId: string, index: number): string {
    if (values[membershipId] !== undefined) return values[membershipId]
    const existing = ratingQueries[index]?.data?.find((r) => r.attribute === null)
    return existing ? existing.value.toString() : ''
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const items: BulkRatingItem[] = []
      members.forEach((m, i) => {
        const v = valueFor(m.id, i)
        if (v !== '') items.push({ membership: m.id, value: Number(v) })
      })
      return bulkRate(eventId as string, items)
    },
    onSuccess: () => {
      members.forEach((m) =>
        queryClient.invalidateQueries({ queryKey: ['ratings', m.id, eventId] }),
      )
      setValues({})
    },
  })

  return (
    <div>
      <div className="inset">
        <h2>Rate the squad</h2>
        <p>Enter an overall match mark for each player.</p>
      </div>
      <div className="card">
        <div className="list-stack">
          {members.map((m, i) => (
            <div key={m.id} className="row">
              <div className="avatar">{(m.user.name || m.user.email).slice(0, 2).toUpperCase()}</div>
              <div className="grow t1">{m.user.name || m.user.email}</div>
              <input
                type="number"
                min={0}
                max={10}
                step={0.5}
                style={{ width: 80 }}
                value={valueFor(m.id, i)}
                onChange={(e) => setValues((v) => ({ ...v, [m.id]: e.target.value }))}
                placeholder="—"
              />
            </div>
          ))}
          {members.length === 0 && <p style={{ margin: 0 }}>No squad members yet.</p>}
        </div>
        {saveMutation.isError && <p className="error-text">Couldn't save ratings.</p>}
        <button
          className="btn btn-primary"
          type="button"
          style={{ marginTop: 16 }}
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
        >
          {saveMutation.isPending ? 'Saving…' : 'Save ratings'}
        </button>
      </div>
    </div>
  )
}
