import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useMyMembership } from '../hooks/useMyMembership'
import { getTeamRecord, listAttendance, listEvents, type Event, type FormResult } from '../api/events'
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from '../api/boards'
import PageHeaderAction from '../components/PageHeaderAction'
import EventTimeline from '../components/EventTimeline'

const FORM_CLASS: Record<FormResult, string> = { W: 'w', D: 'd', L: 'l' }

function formatDateTime(value: string | null) {
  if (!value) return null
  return new Date(value).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function eventTitle(event: Event) {
  if (event.type === 'match') return event.opponent ? `vs ${event.opponent}` : 'Match'
  return event.title || 'Training'
}

export default function TeamHome() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string
  const queryClient = useQueryClient()
  const { membership, isCoachOrAdmin } = useMyMembership(teamId)
  const [newBody, setNewBody] = useState('')
  const [newPinned, setNewPinned] = useState(true)

  const nextEventsQuery = useQuery({
    queryKey: ['events', teamId, 'upcoming'],
    queryFn: () => listEvents(teamId, { when: 'upcoming' }),
  })
  const nextEvent = nextEventsQuery.data?.[0]

  const attendanceQuery = useQuery({
    queryKey: ['attendance', nextEvent?.id],
    queryFn: () => listAttendance(nextEvent!.id),
    enabled: !!nextEvent,
  })

  const recordQuery = useQuery({
    queryKey: ['record', teamId],
    queryFn: () => getTeamRecord(teamId),
  })

  const pinnedQuery = useQuery({
    queryKey: ['announcements', teamId, 'pinned'],
    queryFn: () => listAnnouncements(teamId, true),
  })
  const allAnnouncementsQuery = useQuery({
    queryKey: ['announcements', teamId, 'all'],
    queryFn: () => listAnnouncements(teamId),
    enabled: isCoachOrAdmin,
  })

  function invalidateAnnouncements() {
    queryClient.invalidateQueries({ queryKey: ['announcements', teamId] })
  }

  const createMutation = useMutation({
    mutationFn: () => createAnnouncement(teamId, newBody, newPinned),
    onSuccess: () => {
      setNewBody('')
      invalidateAnnouncements()
    },
  })
  const togglePinMutation = useMutation({
    mutationFn: ({ id, isPinned }: { id: string; isPinned: boolean }) =>
      updateAnnouncement(id, { is_pinned: isPinned }),
    onSuccess: invalidateAnnouncements,
  })
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAnnouncement(id),
    onSuccess: invalidateAnnouncements,
  })

  const myAttendance = attendanceQuery.data?.find((a) => a.membership.id === membership?.id)
  const record = recordQuery.data

  return (
    <div>
      <PageHeaderAction>
        <Link className="btn btn-ghost" to="settings">
          My Profile
        </Link>
      </PageHeaderAction>

      {nextEvent && !attendanceQuery.isLoading && !myAttendance && (
        <div className="card" style={{ marginBottom: 16, borderColor: 'var(--warning)' }}>
          <p style={{ margin: 0 }}>
            You haven't responded to <strong>{eventTitle(nextEvent)}</strong> yet.{' '}
            <Link to={`schedule/${nextEvent.id}`}>RSVP now</Link>
          </p>
        </div>
      )}

      <div className="card-grid">
        <div className="card">
          <h3>Next up</h3>
          {nextEvent ? (
            <Link
              to={`schedule/${nextEvent.id}`}
              className={`row event-row${nextEvent.type === 'match' ? ' is-match' : ''}`}
              style={{ marginTop: 8 }}
            >
              <div className="grow">
                <div className="t1">{eventTitle(nextEvent)}</div>
                <EventTimeline
                  meetTime={nextEvent.meet_time}
                  startTime={nextEvent.start_time}
                  startLabel={nextEvent.type === 'match' ? 'Kickoff' : 'Start'}
                />
              </div>
            </Link>
          ) : (
            <p style={{ margin: 0 }}>No upcoming events.</p>
          )}
        </div>

        {record && record.played > 0 && (
          <div className="card">
            <h3>Form</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
              <span className="num" style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                {record.wins}W {record.draws}D {record.losses}L
              </span>
              <div className="form-guide">
                {record.form.map((result, i) => (
                  <span key={i} className={`fg ${FORM_CLASS[result]}`}>
                    {result}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {pinnedQuery.data?.map((a) => (
          <div key={a.id} className="card">
            <span className="badge">Pinned</span>
            <p style={{ marginTop: 8, marginBottom: 4 }}>{a.body}</p>
            <p className="label" style={{ margin: 0 }}>
              {a.author ? a.author.user.name || a.author.user.email : 'Unknown'} ·{' '}
              {formatDateTime(a.created_at)}
            </p>
          </div>
        ))}

        {isCoachOrAdmin && (
          <div className="card">
            <h3>Announcements</h3>
            <div className="field" style={{ marginTop: 8 }}>
              <input
                type="text"
                placeholder="Write an announcement…"
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
              />
            </div>
            <label className="label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={newPinned}
                onChange={(e) => setNewPinned(e.target.checked)}
              />
              Pin to Home
            </label>
            <button
              className="btn btn-primary"
              type="button"
              style={{ marginTop: 12 }}
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending || !newBody.trim()}
            >
              Post
            </button>

            <div className="list-stack" style={{ marginTop: 16 }}>
              {allAnnouncementsQuery.data?.map((a) => (
                <div key={a.id} className="row">
                  <div className="grow">
                    <div className="t1">{a.body}</div>
                    <div className="t2">{formatDateTime(a.created_at)}</div>
                  </div>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => togglePinMutation.mutate({ id: a.id, isPinned: !a.is_pinned })}
                  >
                    {a.is_pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button
                    className="btn btn-danger"
                    type="button"
                    onClick={() => deleteMutation.mutate(a.id)}
                  >
                    Delete
                  </button>
                </div>
              ))}
              {allAnnouncementsQuery.data?.length === 0 && (
                <p style={{ margin: 0 }}>No announcements yet.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
