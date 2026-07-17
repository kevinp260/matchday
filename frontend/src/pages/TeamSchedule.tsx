import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useMyMembership } from '../hooks/useMyMembership'
import PageHeaderAction from '../components/PageHeaderAction'
import EventTimeline from '../components/EventTimeline'
import Drawer from '../components/Drawer'
import Select from '../components/Select'
import DateInput from '../components/DateInput'
import {
  createEvent,
  listEvents,
  type Event,
  type EventType,
  type HomeAway,
} from '../api/events'

function eventTitle(event: Event) {
  if (event.type === 'match') {
    return event.opponent ? `vs ${event.opponent}` : 'Match'
  }
  return event.title || 'Training'
}

function eventScore(event: Event) {
  if (event.type !== 'match' || event.our_score == null || event.opponent_score == null) {
    return null
  }
  return `${event.our_score}–${event.opponent_score}`
}

function resultColor(event: Event): string {
  if (event.our_score == null || event.opponent_score == null) return 'var(--ink-2)'
  if (event.our_score > event.opponent_score) return 'var(--success)'
  if (event.our_score < event.opponent_score) return 'var(--danger)'
  return 'var(--ink-2)'
}

const WINDOW_OPTIONS: { label: string; days: number | null }[] = [
  { label: 'Next 2 weeks', days: 14 },
  { label: 'Next month', days: 30 },
  { label: 'Next 3 months', days: 90 },
  { label: 'All upcoming', days: null },
]
const WINDOW_SELECT_OPTIONS = WINDOW_OPTIONS.map((opt) => ({
  value: opt.days === null ? 'all' : String(opt.days),
  label: opt.label,
}))
const DEFAULT_WINDOW_DAYS = 30

function startOfWeek(date: Date): Date {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  const day = copy.getDay()
  const diff = (day === 0 ? -6 : 1) - day // shift back to Monday
  copy.setDate(copy.getDate() + diff)
  return copy
}

// "This week" / "Next week" / "In 3 weeks" / "In 2 months", and the
// equivalent past-tense forms for the Past tab.
function relativeWeekLabel(date: Date, today: Date): string {
  const diffWeeks = Math.round(
    (startOfWeek(date).getTime() - startOfWeek(today).getTime()) / (7 * 86400000),
  )

  if (diffWeeks === 0) return 'This week'
  if (diffWeeks === 1) return 'Next week'
  if (diffWeeks === -1) return 'Last week'
  if (Math.abs(diffWeeks) <= 4) {
    return diffWeeks > 0 ? `In ${diffWeeks} weeks` : `${-diffWeeks} weeks ago`
  }

  const diffMonths = Math.round(diffWeeks / 4.345)
  if (diffMonths === 0) {
    return diffWeeks > 0 ? `In ${diffWeeks} weeks` : `${-diffWeeks} weeks ago`
  }
  if (diffMonths === 1) return 'In a month'
  if (diffMonths === -1) return 'A month ago'
  return diffMonths > 0 ? `In ${diffMonths} months` : `${-diffMonths} months ago`
}

function groupByRelativeWeek(events: Event[], today: Date) {
  const groups: { label: string; events: Event[] }[] = []
  for (const event of events) {
    const label = relativeWeekLabel(new Date(event.start_time), today)
    const last = groups[groups.length - 1]
    if (last && last.label === label) {
      last.events.push(event)
    } else {
      groups.push({ label, events: [event] })
    }
  }
  return groups
}

export default function TeamSchedule() {
  const { id } = useParams<{ id: string }>()
  const teamId = id as string
  const queryClient = useQueryClient()
  const { isCoachOrAdmin } = useMyMembership(teamId)

  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming')
  const [windowDays, setWindowDays] = useState<number | null>(DEFAULT_WINDOW_DAYS)
  const [showForm, setShowForm] = useState(false)
  const [type, setType] = useState<EventType>('training')
  const [title, setTitle] = useState('')
  const [startTime, setStartTime] = useState('')
  const [meetTime, setMeetTime] = useState('')
  const [location, setLocation] = useState('')
  const [opponent, setOpponent] = useState('')
  const [homeAway, setHomeAway] = useState<HomeAway>('home')
  const [recurUntil, setRecurUntil] = useState('')
  const [notes, setNotes] = useState('')

  const eventsQuery = useQuery({
    queryKey: ['events', teamId, when],
    queryFn: () => listEvents(teamId, { when }),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createEvent(teamId, {
        type,
        title: type === 'training' ? title : undefined,
        start_time: new Date(startTime).toISOString(),
        meet_time: meetTime ? new Date(meetTime).toISOString() : null,
        location,
        notes,
        opponent: type === 'match' ? opponent : undefined,
        home_away: type === 'match' ? homeAway : undefined,
        recurrence_rule: type === 'training' && recurUntil ? { until: recurUntil } : null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events', teamId] })
      setShowForm(false)
      setType('training')
      setTitle('')
      setStartTime('')
      setMeetTime('')
      setLocation('')
      setOpponent('')
      setHomeAway('home')
      setRecurUntil('')
      setNotes('')
    },
  })

  function handleCreate() {
    if (!startTime) return
    createMutation.mutate()
  }

  const today = new Date()
  const windowed = (eventsQuery.data ?? []).filter((event) => {
    if (when !== 'upcoming' || windowDays === null) return true
    const cutoff = new Date(today)
    cutoff.setDate(cutoff.getDate() + windowDays)
    return new Date(event.start_time) <= cutoff
  })
  const ordered = when === 'past' ? [...windowed].reverse() : windowed
  const groups = groupByRelativeWeek(ordered, today)

  return (
    <>
      {isCoachOrAdmin && (
        <PageHeaderAction>
          <button className="btn btn-ghost" type="button" onClick={() => setShowForm(true)}>
            New event
          </button>
        </PageHeaderAction>
      )}

      {isCoachOrAdmin && (
        <Drawer open={showForm} onClose={() => setShowForm(false)} title="New event">
          <div className="field">
            <span className="label">Type</span>
            <div className="seg" role="group" aria-label="Event type">
              <button
                type="button"
                className={type === 'training' ? 'on' : undefined}
                aria-pressed={type === 'training'}
                onClick={() => setType('training')}
              >
                Training
              </button>
              <button
                type="button"
                className={type === 'match' ? 'on' : undefined}
                aria-pressed={type === 'match'}
                onClick={() => setType('match')}
              >
                Match
              </button>
            </div>
          </div>

          {type === 'training' && (
            <div className="field">
              <label className="label" htmlFor="event-title">
                Title (optional)
              </label>
              <input
                id="event-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          )}

          {type === 'match' && (
            <>
              <div className="field">
                <label className="label" htmlFor="event-opponent">
                  Opponent
                </label>
                <input
                  id="event-opponent"
                  type="text"
                  value={opponent}
                  onChange={(e) => setOpponent(e.target.value)}
                />
              </div>
              <div className="field">
                <span className="label">Home / away</span>
                <div className="seg" role="group" aria-label="Home or away">
                  <button
                    type="button"
                    className={homeAway === 'home' ? 'on' : undefined}
                    aria-pressed={homeAway === 'home'}
                    onClick={() => setHomeAway('home')}
                  >
                    Home
                  </button>
                  <button
                    type="button"
                    className={homeAway === 'away' ? 'on' : undefined}
                    aria-pressed={homeAway === 'away'}
                    onClick={() => setHomeAway('away')}
                  >
                    Away
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="event-start">
                Start time
              </label>
              <DateInput
                id="event-start"
                mode="datetime"
                value={startTime}
                onChange={setStartTime}
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="event-meet">
                Meet time (optional)
              </label>
              <DateInput id="event-meet" mode="datetime" value={meetTime} onChange={setMeetTime} />
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="event-location">
              Location (optional)
            </label>
            <input
              id="event-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="event-notes">
              Notes (optional)
            </label>
            <textarea
              id="event-notes"
              rows={3}
              placeholder="e.g. bring both kits, meet at the car park"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {type === 'training' && (
            <div className="field">
              <label className="label" htmlFor="event-recur">
                Repeats weekly until (optional)
              </label>
              <DateInput id="event-recur" mode="date" value={recurUntil} onChange={setRecurUntil} />
            </div>
          )}

          {createMutation.isError && <p className="error-text">Couldn't create that event.</p>}

          <button
            className="btn btn-primary"
            type="button"
            onClick={handleCreate}
            disabled={createMutation.isPending || !startTime}
          >
            {createMutation.isPending ? 'Creating…' : 'Create event'}
          </button>
        </Drawer>
      )}

      <div className="inset" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <div className="seg" role="group" aria-label="Upcoming or past events">
          <button
            type="button"
            className={when === 'upcoming' ? 'on' : undefined}
            aria-pressed={when === 'upcoming'}
            onClick={() => setWhen('upcoming')}
          >
            Upcoming
          </button>
          <button
            type="button"
            className={when === 'past' ? 'on' : undefined}
            aria-pressed={when === 'past'}
            onClick={() => setWhen('past')}
          >
            Past
          </button>
        </div>

        {when === 'upcoming' && (
          <Select
            label="Time window"
            value={windowDays === null ? 'all' : String(windowDays)}
            onChange={(v) => setWindowDays(v === 'all' ? null : Number(v))}
            options={WINDOW_SELECT_OPTIONS}
          />
        )}
      </div>

      {groups.map((group) => (
        <div key={group.label}>
          <h3 className="section-heading">{group.label}</h3>
          <div className="card-grid">
            {group.events.map((event) => (
              <Link
                key={event.id}
                to={`${event.id}`}
                className={`row event-row${event.type === 'match' ? ' is-match' : ''}`}
              >
                <div className="grow">
                  <div className="t1">
                    {eventTitle(event)}
                    {event.status === 'cancelled' && (
                      <span className="status s-out" style={{ marginLeft: 8 }}>
                        Cancelled
                      </span>
                    )}
                    {eventScore(event) && (
                      <span className="num" style={{ marginLeft: 8, color: resultColor(event) }}>
                        {eventScore(event)}
                      </span>
                    )}
                  </div>
                  <EventTimeline
                    meetTime={event.meet_time}
                    startTime={event.start_time}
                    startLabel={event.type === 'match' ? 'Kickoff' : 'Start'}
                    location={event.location}
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>
      ))}
      {groups.length === 0 && (
        <p className="inset">No {when} events{when === 'upcoming' && windowDays ? ' in this window' : ''}.</p>
      )}
    </>
  )
}
