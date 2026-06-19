import { call } from './client'
import type { Membership, Position } from './teams'

const BASE = '/api'

export type LineupFormat = 5 | 6 | 7 | 9 | 11
export type SlotRole = 'starter' | 'bench'

export interface LineupSlot {
  id: string
  lineup: string
  // The full Membership shape (not the lighter events.MembershipSummary) --
  // the backend nests it specifically so positions/jersey_number are available
  // for out-of-position highlighting and token labels.
  membership: Membership | null
  position: Position | null
  x: number
  y: number
  role: SlotRole
}

export interface Lineup {
  id: string
  event: string
  format: LineupFormat
  formation: string
  slots: LineupSlot[]
  created_at: string
}

export interface SlotUpdate {
  membership_id?: string | null
  position_id?: string | null
  x?: number
  y?: number
  role?: SlotRole
}

export function getLineup(eventId: string): Promise<Lineup> {
  return call(`${BASE}/events/${eventId}/lineup/`)
}

export function createOrResetLineup(
  eventId: string,
  format: LineupFormat,
  formation: string,
): Promise<Lineup> {
  return call(`${BASE}/events/${eventId}/lineup/`, {
    method: 'PUT',
    body: JSON.stringify({ format, formation }),
  })
}

export function updateSlot(slotId: string, payload: SlotUpdate): Promise<LineupSlot> {
  return call(`${BASE}/slots/${slotId}/`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export function addToBench(eventId: string, membershipId: string): Promise<LineupSlot> {
  return call(`${BASE}/events/${eventId}/lineup/bench/`, {
    method: 'POST',
    body: JSON.stringify({ membership_id: membershipId }),
  })
}

export function removeBenchSlot(slotId: string): Promise<void> {
  return call(`${BASE}/slots/${slotId}/`, { method: 'DELETE' })
}
