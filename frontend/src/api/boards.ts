import { call } from './client'
import type { MembershipSummary } from './events'

const BASE = '/api'

export interface Announcement {
  id: string
  team: string
  author: MembershipSummary | null
  body: string
  is_pinned: boolean
  created_at: string
}

export interface Comment {
  id: string
  event: string
  author: MembershipSummary | null
  body: string
  created_at: string
}

export function listAnnouncements(teamId: string, pinnedOnly = false): Promise<Announcement[]> {
  const query = pinnedOnly ? '?pinned=true' : ''
  return call(`${BASE}/teams/${teamId}/announcements/${query}`)
}

export function createAnnouncement(
  teamId: string,
  body: string,
  isPinned = false,
): Promise<Announcement> {
  return call(`${BASE}/teams/${teamId}/announcements/`, {
    method: 'POST',
    body: JSON.stringify({ body, is_pinned: isPinned }),
  })
}

export function updateAnnouncement(
  id: string,
  payload: { body?: string; is_pinned?: boolean },
): Promise<Announcement> {
  return call(`${BASE}/announcements/${id}/`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export function deleteAnnouncement(id: string): Promise<void> {
  return call(`${BASE}/announcements/${id}/`, { method: 'DELETE' })
}

export function listComments(eventId: string): Promise<Comment[]> {
  return call(`${BASE}/events/${eventId}/comments/`)
}

export function createComment(eventId: string, body: string): Promise<Comment> {
  return call(`${BASE}/events/${eventId}/comments/`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  })
}

export function deleteComment(id: string): Promise<void> {
  return call(`${BASE}/comments/${id}/`, { method: 'DELETE' })
}
