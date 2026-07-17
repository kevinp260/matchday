import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useMyMembership } from '../hooks/useMyMembership'
import {
  cancelEvent,
  getEvent,
  listAttendance,
  setMyAttendance,
  setResult,
  updateEvent,
  type AttendanceStatus,
  type HomeAway,
} from '../api/events'
import { getTeam } from '../api/teams'
import { createComment, deleteComment, listComments } from '../api/boards'
import EventTimeline from '../components/EventTimeline'
import Drawer from '../components/Drawer'
import DateInput from '../components/DateInput'

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  attending: 'Attending',
  maybe: 'Maybe',
  declined: "Can't make it",
}

// ISO timestamp -> the local 'YYYY-MM-DDTHH:mm' wall-clock string DateInput
// works with (the inverse of the `new Date(value).toISOString()` done on save).
function toLocalInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function EventDetail() {
  const { id, eventId } = useParams<{ id: string; eventId: string }>()
  const teamId = id as string
  const { membership, membersQuery, isCoachOrAdmin } = useMyMembership(teamId)
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [editingResult, setEditingResult] = useState(false)
  const [ourScoreInput, setOurScoreInput] = useState('')
  const [opponentScoreInput, setOpponentScoreInput] = useState('')
  const [commentBody, setCommentBody] = useState('')

  const [editOpen, setEditOpen] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editOpponent, setEditOpponent] = useState('')
  const [editHomeAway, setEditHomeAway] = useState<HomeAway>('home')
  const [editStart, setEditStart] = useState('')
  const [editMeet, setEditMeet] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [editNotes, setEditNotes] = useState('')

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => getEvent(eventId as string),
  })
  const attendanceQuery = useQuery({
    queryKey: ['attendance', eventId],
    queryFn: () => listAttendance(eventId as string),
  })
  const teamQuery = useQuery({ queryKey: ['team', teamId], queryFn: () => getTeam(teamId) })
  const commentsQuery = useQuery({
    queryKey: ['comments', eventId],
    queryFn: () => listComments(eventId as string),
  })

  const rsvpMutation = useMutation({
    mutationFn: (status: AttendanceStatus) =>
      setMyAttendance(eventId as string, status, reason || undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attendance', eventId] }),
  })

  const resultMutation = useMutation({
    mutationFn: () =>
      setResult(eventId as string, Number(ourScoreInput), Number(opponentScoreInput)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event', eventId] })
      queryClient.invalidateQueries({ queryKey: ['events', teamId] })
      queryClient.invalidateQueries({ queryKey: ['record', teamId] })
      setEditingResult(false)
    },
  })

  const commentMutation = useMutation({
    mutationFn: () => createComment(eventId as string, commentBody),
    onSuccess: () => {
      setCommentBody('')
      queryClient.invalidateQueries({ queryKey: ['comments', eventId] })
    },
  })
  const cancelMutation = useMutation({
    mutationFn: () => cancelEvent(eventId as string),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event', eventId] })
      queryClient.invalidateQueries({ queryKey: ['events', teamId] })
    },
  })
  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => deleteComment(commentId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['comments', eventId] }),
  })

  const editMutation = useMutation({
    mutationFn: () =>
      updateEvent(eventId as string, {
        title: editTitle,
        opponent: editOpponent,
        home_away: event?.type === 'match' ? editHomeAway : undefined,
        start_time: new Date(editStart).toISOString(),
        meet_time: editMeet ? new Date(editMeet).toISOString() : null,
        location: editLocation,
        notes: editNotes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event', eventId] })
      queryClient.invalidateQueries({ queryKey: ['events', teamId] })
      setEditOpen(false)
    },
  })

  const event = eventQuery.data

  function openEditForm() {
    if (!event) return
    setEditTitle(event.title)
    setEditOpponent(event.opponent)
    setEditHomeAway(event.home_away || 'home')
    setEditStart(toLocalInputValue(event.start_time))
    setEditMeet(toLocalInputValue(event.meet_time))
    setEditLocation(event.location)
    setEditNotes(event.notes)
    editMutation.reset()
    setEditOpen(true)
  }

  function openResultForm() {
    setOurScoreInput(event?.our_score?.toString() ?? '')
    setOpponentScoreInput(event?.opponent_score?.toString() ?? '')
    setEditingResult(true)
  }

  const myAttendance = attendanceQuery.data?.find((a) => a.membership.id === membership?.id)

  const counts = { attending: 0, maybe: 0, declined: 0 }
  for (const a of attendanceQuery.data ?? []) {
    counts[a.status] += 1
  }

  const respondedIds = new Set((attendanceQuery.data ?? []).map((a) => a.membership.id))
  const noResponse = (membersQuery.data ?? []).filter((m) => !respondedIds.has(m.id))

  const hasResult = event?.our_score != null && event?.opponent_score != null
  const isCancelled = event?.status === 'cancelled'
  const canCancel = !!event && !isCancelled && new Date(event.start_time) > new Date()
  const isAway = event?.home_away === 'away'
  const ourName = teamQuery.data?.name ?? 'Us'
  const theirName = event?.opponent || 'Opponent'
  const resultClass =
    hasResult && event
      ? event.our_score! > event.opponent_score!
        ? 'win'
        : event.our_score! < event.opponent_score!
          ? 'loss'
          : ''
      : ''

  return (
    <div>
      <div className="inset">
        <h2>
          {!event
            ? 'Loading…'
            : event.type === 'match'
              ? event.opponent
                ? `vs ${event.opponent}`
                : 'Match'
              : event.title || 'Training'}
          {isCancelled && (
            <span className="status s-out" style={{ marginLeft: 10, verticalAlign: 'middle' }}>
              Cancelled
            </span>
          )}
        </h2>
        {event && (
          <EventTimeline
            meetTime={event.meet_time}
            startTime={event.start_time}
            startLabel={event.type === 'match' ? 'Kickoff' : 'Start'}
            location={event.location}
          />
        )}

        {event?.notes && <p style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>{event.notes}</p>}

        {event && (
          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn btn-ghost" to="tactics">
              Tactics board
            </Link>
            {isCoachOrAdmin && !isCancelled && (
              <button className="btn btn-ghost" type="button" onClick={openEditForm}>
                Edit details
              </button>
            )}
            {isCoachOrAdmin && canCancel && (
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
              >
                Cancel event
              </button>
            )}
          </div>
        )}
        {cancelMutation.isError && <p className="error-text">Couldn't cancel that event.</p>}
      </div>

      {isCoachOrAdmin && event && (
        <Drawer open={editOpen} onClose={() => setEditOpen(false)} title="Edit details">
          {event.type === 'match' ? (
            <>
              <div className="field">
                <label className="label" htmlFor="edit-opponent">
                  Opponent
                </label>
                <input
                  id="edit-opponent"
                  type="text"
                  value={editOpponent}
                  onChange={(e) => setEditOpponent(e.target.value)}
                />
              </div>
              <div className="field">
                <span className="label">Home / away</span>
                <div className="seg" role="group" aria-label="Home or away">
                  <button
                    type="button"
                    className={editHomeAway === 'home' ? 'on' : undefined}
                    aria-pressed={editHomeAway === 'home'}
                    onClick={() => setEditHomeAway('home')}
                  >
                    Home
                  </button>
                  <button
                    type="button"
                    className={editHomeAway === 'away' ? 'on' : undefined}
                    aria-pressed={editHomeAway === 'away'}
                    onClick={() => setEditHomeAway('away')}
                  >
                    Away
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="field">
              <label className="label" htmlFor="edit-title">
                Title (optional)
              </label>
              <input
                id="edit-title"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>
          )}

          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="edit-start">
                Start time
              </label>
              <DateInput id="edit-start" mode="datetime" value={editStart} onChange={setEditStart} />
            </div>
            <div className="field">
              <label className="label" htmlFor="edit-meet">
                Meet time (optional)
              </label>
              <DateInput id="edit-meet" mode="datetime" value={editMeet} onChange={setEditMeet} />
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="edit-location">
              Location (optional)
            </label>
            <input
              id="edit-location"
              type="text"
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="edit-notes">
              Notes (optional)
            </label>
            <textarea
              id="edit-notes"
              rows={3}
              placeholder="e.g. bring both kits, meet at the car park"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
            />
          </div>

          {editMutation.isError && <p className="error-text">Couldn't save those changes.</p>}

          <button
            className="btn btn-primary"
            type="button"
            onClick={() => editMutation.mutate()}
            disabled={editMutation.isPending || !editStart}
          >
            {editMutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </Drawer>
      )}

      <div className="card-grid event-grid">
        {event?.type === 'match' && (
          <div className="card">
            {hasResult && !editingResult ? (
              <>
                <div className="score">
                  <span className="team">{isAway ? theirName : ourName}</span>
                  <span className={`nums ${resultClass}`}>
                    {isAway
                      ? `${event.opponent_score} – ${event.our_score}`
                      : `${event.our_score} – ${event.opponent_score}`}
                  </span>
                  <span className="team right">{isAway ? ourName : theirName}</span>
                </div>
                {isCoachOrAdmin && (
                  <div className="inline-form" style={{ marginTop: 12 }}>
                    <button className="btn btn-ghost" type="button" onClick={openResultForm}>
                      Change result
                    </button>
                    <Link className="btn btn-ghost" to="ratings">
                      Rate the squad
                    </Link>
                  </div>
                )}
              </>
            ) : isCancelled ? (
              <p style={{ margin: 0 }}>This match was cancelled.</p>
            ) : isCoachOrAdmin ? (
              <>
                <h3>Set result</h3>
                <div className="inline-form" style={{ marginTop: 12 }}>
                  <input
                    type="number"
                    min={0}
                    placeholder={ourName}
                    value={ourScoreInput}
                    onChange={(e) => setOurScoreInput(e.target.value)}
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder={theirName}
                    value={opponentScoreInput}
                    onChange={(e) => setOpponentScoreInput(e.target.value)}
                  />
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => resultMutation.mutate()}
                    disabled={
                      resultMutation.isPending || ourScoreInput === '' || opponentScoreInput === ''
                    }
                  >
                    Save
                  </button>
                  {editingResult && (
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => setEditingResult(false)}
                    >
                      Cancel
                    </button>
                  )}
                </div>
                {resultMutation.isError && (
                  <p className="error-text">Couldn't save that result.</p>
                )}
              </>
            ) : (
              <p style={{ margin: 0 }}>Result not set yet.</p>
            )}
          </div>
        )}

        <div className="card">
          <h3>Your RSVP</h3>
          {isCancelled ? (
            <p style={{ margin: 0 }}>This event was cancelled -- no RSVP needed.</p>
          ) : (
            <>
              <div className="inline-form" style={{ marginTop: 12, marginBottom: 12 }}>
                {(['attending', 'maybe', 'declined'] as AttendanceStatus[]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`btn ${myAttendance?.status === status ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => rsvpMutation.mutate(status)}
                    disabled={rsvpMutation.isPending}
                  >
                    {STATUS_LABEL[status]}
                  </button>
                ))}
              </div>
              <div className="field">
                <label className="label" htmlFor="rsvp-reason">
                  Reason (optional, e.g. on a decline)
                </label>
                <input
                  id="rsvp-reason"
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. injured, back in 2 weeks"
                />
              </div>
            </>
          )}
        </div>

        <div className="card card-attendance">
          <h3>Attendance</h3>
          <div style={{ display: 'flex', gap: 12, margin: '12px 0' }}>
            <span className="status s-go">{counts.attending} in</span>
            <span className="status s-maybe">{counts.maybe} maybe</span>
            <span className="status s-out">{counts.declined} out</span>
          </div>

          <div className="list-stack">
            {attendanceQuery.data?.map((a) => (
              <div key={a.id} className="row">
                <div className="avatar">
                  {(a.membership.user.name || a.membership.user.email).slice(0, 2).toUpperCase()}
                </div>
                <div className="grow">
                  <div className="t1">{a.membership.user.name || a.membership.user.email}</div>
                  {a.reason && <div className="t2">{a.reason}</div>}
                </div>
                <span
                  className={`status ${
                    a.status === 'attending' ? 's-go' : a.status === 'maybe' ? 's-maybe' : 's-out'
                  }`}
                >
                  {STATUS_LABEL[a.status]}
                </span>
              </div>
            ))}
          </div>

          {noResponse.length > 0 && (
            <>
              <p className="label" style={{ marginTop: 16 }}>
                {noResponse.length} not responded
              </p>
              <div className="list-stack">
                {noResponse.map((m) => (
                  <div key={m.id} className="row">
                    <div className="avatar">
                      {(m.user.name || m.user.email).slice(0, 2).toUpperCase()}
                    </div>
                    <div className="grow t1">{m.user.name || m.user.email}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="card">
          <h3>Comments</h3>
          <div className="list-stack" style={{ marginTop: 8, marginBottom: 12 }}>
            {commentsQuery.data?.map((c) => (
              <div key={c.id} className="row">
                <div className="avatar">
                  {c.author
                    ? (c.author.user.name || c.author.user.email).slice(0, 2).toUpperCase()
                    : '?'}
                </div>
                <div className="grow">
                  <div className="t1">
                    {c.author ? c.author.user.name || c.author.user.email : 'Unknown'}
                  </div>
                  <div className="t2">{c.body}</div>
                </div>
                {(c.author?.id === membership?.id || isCoachOrAdmin) && (
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => deleteCommentMutation.mutate(c.id)}
                  >
                    Delete
                  </button>
                )}
              </div>
            ))}
            {commentsQuery.data?.length === 0 && <p style={{ margin: 0 }}>No comments yet.</p>}
          </div>
          <div className="inline-form">
            <input
              type="text"
              placeholder="Kit, carpools, etc."
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
            />
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => commentMutation.mutate()}
              disabled={commentMutation.isPending || !commentBody.trim()}
            >
              Post
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
