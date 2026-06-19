import { call } from './client'
import type { MembershipSummary } from './events'

const BASE = '/api'

export interface RatingAttribute {
  id: string
  team: string
  name: string
  scale_max: number
  sort_order: number
  is_active: boolean
}

export interface RatingAttributeCreate {
  name: string
  scale_max?: number
}

export interface RatingAttributeUpdate {
  name?: string
  scale_max?: number
  sort_order?: number
  is_active?: boolean
}

export interface Rating {
  id: string
  membership: string
  attribute: string | null
  event: string | null
  value: number
  rated_by: MembershipSummary | null
  created_at: string
}

export interface RatingInput {
  attribute?: string | null
  event?: string | null
  value: number
}

export interface BulkRatingItem {
  membership: string
  attribute?: string | null
  value: number
}

export function listRatingAttributes(teamId: string): Promise<RatingAttribute[]> {
  return call(`${BASE}/teams/${teamId}/rating-attributes/`)
}

export function createRatingAttribute(
  teamId: string,
  payload: RatingAttributeCreate,
): Promise<RatingAttribute> {
  return call(`${BASE}/teams/${teamId}/rating-attributes/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateRatingAttribute(
  id: string,
  payload: RatingAttributeUpdate,
): Promise<RatingAttribute> {
  return call(`${BASE}/rating-attributes/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteRatingAttribute(id: string): Promise<void> {
  return call(`${BASE}/rating-attributes/${id}/`, { method: 'DELETE' })
}

export function getMemberRatings(membershipId: string, eventId?: string): Promise<Rating[]> {
  const query = eventId ? `?event=${eventId}` : ''
  return call(`${BASE}/members/${membershipId}/ratings/${query}`)
}

export function setMemberRating(membershipId: string, payload: RatingInput): Promise<Rating> {
  return call(`${BASE}/members/${membershipId}/ratings/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function bulkRate(eventId: string, ratings: BulkRatingItem[]): Promise<Rating[]> {
  return call(`${BASE}/events/${eventId}/ratings/bulk/`, {
    method: 'POST',
    body: JSON.stringify({ ratings }),
  })
}
