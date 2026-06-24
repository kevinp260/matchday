import { call } from './client'
import type { Role, UserSummary } from './teams'

const BASE = '/api'

export type EventType = 'match' | 'training'
export type EventStatus = 'scheduled' | 'cancelled'
export type HomeAway = '' | 'home' | 'away'
export type AttendanceStatus = 'attending' | 'maybe' | 'declined'

export interface RecurrenceRule {
  until: string
}

export interface Event {
  id: string
  team: string
  type: EventType
  status: EventStatus
  title: string
  start_time: string
  end_time: string | null
  meet_time: string | null
  location: string
  notes: string
  created_by: string | null
  opponent: string
  home_away: HomeAway
  our_score: number | null
  opponent_score: number | null
  recurrence_rule: RecurrenceRule | null
  created_at: string
}

export interface EventCreate {
  type: EventType
  title?: string
  start_time: string
  end_time?: string | null
  meet_time?: string | null
  location?: string
  notes?: string
  opponent?: string
  home_away?: HomeAway
  recurrence_rule?: RecurrenceRule | null
}

export interface EventUpdate {
  title?: string
  start_time?: string
  end_time?: string | null
  meet_time?: string | null
  location?: string
  notes?: string
  opponent?: string
  home_away?: HomeAway
}

export interface MembershipSummary {
  id: string
  user: UserSummary
  role: Role
}

export interface Attendance {
  id: string
  membership: MembershipSummary
  status: AttendanceStatus
  reason: string
  responded_at: string
}

export interface EventListFilters {
  type?: EventType
  when?: 'upcoming' | 'past'
}

export function listEvents(teamId: string, filters: EventListFilters = {}): Promise<Event[]> {
  const params = new URLSearchParams()
  if (filters.type) params.set('type', filters.type)
  if (filters.when) params.set('when', filters.when)
  const query = params.toString()
  return call(`${BASE}/teams/${teamId}/events/${query ? `?${query}` : ''}`)
}

export function createEvent(teamId: string, payload: EventCreate): Promise<Event> {
  return call(`${BASE}/teams/${teamId}/events/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getEvent(id: string): Promise<Event> {
  return call(`${BASE}/events/${id}/`)
}

export function updateEvent(id: string, payload: EventUpdate): Promise<Event> {
  return call(`${BASE}/events/${id}/`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export function cancelEvent(id: string): Promise<Event> {
  return call(`${BASE}/events/${id}/cancel/`, { method: 'POST' })
}

export function listAttendance(eventId: string): Promise<Attendance[]> {
  return call(`${BASE}/events/${eventId}/attendance/`)
}

export function setMyAttendance(
  eventId: string,
  status: AttendanceStatus,
  reason?: string,
): Promise<Attendance> {
  return call(`${BASE}/events/${eventId}/attendance/me/`, {
    method: 'PUT',
    body: JSON.stringify({ status, reason: reason ?? '' }),
  })
}

export type FormResult = 'W' | 'D' | 'L'

export interface TeamRecord {
  played: number
  wins: number
  draws: number
  losses: number
  goals_for: number
  goals_against: number
  form: FormResult[]
}

export function setResult(
  eventId: string,
  ourScore: number | null,
  opponentScore: number | null,
): Promise<Event> {
  return call(`${BASE}/events/${eventId}/result/`, {
    method: 'PUT',
    body: JSON.stringify({ our_score: ourScore, opponent_score: opponentScore }),
  })
}

export function getTeamRecord(teamId: string): Promise<TeamRecord> {
  return call(`${BASE}/teams/${teamId}/record/`)
}
