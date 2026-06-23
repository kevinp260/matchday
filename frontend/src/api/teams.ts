import { call } from './client'

const BASE = '/api'

export interface Team {
  id: string
  name: string
  crest: string
  join_code: string
  created_by: string
  created_at: string
}

export type PreferredFoot = '' | 'left' | 'right' | 'both'

export interface UserSummary {
  id: string
  email: string
  name: string
  preferred_foot: PreferredFoot
}

export type Role = 'player' | 'coach' | 'admin'

export type Availability = 'available' | 'injured' | 'unavailable'

export type PositionGroup = 'goalkeeper' | 'defender' | 'midfielder' | 'forward'

export interface Position {
  id: string
  code: string
  name: string
  group: PositionGroup
  sort_order: number
}

export interface MembershipPosition {
  code: string
  name: string
  group: PositionGroup
  order: number
}

export interface Membership {
  id: string
  user: UserSummary
  team: string
  role: Role
  jersey_number: number | null
  is_captain: boolean
  availability: Availability
  availability_note: string
  available_from: string | null
  positions: MembershipPosition[]
  joined_at: string
}

export interface MembershipUpdate {
  jersey_number?: number | null
  is_captain?: boolean
  availability?: Availability
  availability_note?: string
  available_from?: string | null
  position_codes?: string[]
  role?: Role
}

export interface TeamByCodeResult {
  name: string
}

export function listTeams(): Promise<Team[]> {
  return call(`${BASE}/teams/`)
}

export function createTeam(name: string): Promise<Team> {
  return call(`${BASE}/teams/`, { method: 'POST', body: JSON.stringify({ name }) })
}

export function getTeam(id: string): Promise<Team> {
  return call(`${BASE}/teams/${id}/`)
}

export function listMembers(teamId: string): Promise<Membership[]> {
  return call(`${BASE}/teams/${teamId}/members/`)
}

export function updateMembership(id: string, payload: MembershipUpdate): Promise<Membership> {
  return call(`${BASE}/members/${id}/`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export function leaveTeam(id: string): Promise<void> {
  return call(`${BASE}/members/${id}/`, { method: 'DELETE' })
}

export function getPositions(): Promise<Position[]> {
  return call(`${BASE}/positions/`)
}

export function getTeamByCode(code: string): Promise<TeamByCodeResult> {
  return call(`${BASE}/teams/by-code/${code}/`)
}

export function joinTeamByCode(code: string): Promise<Membership> {
  return call(`${BASE}/teams/join-by-code/`, {
    method: 'POST',
    body: JSON.stringify({ code }),
  })
}

export function regenerateJoinCode(teamId: string): Promise<Team> {
  return call(`${BASE}/teams/${teamId}/regenerate-code/`, { method: 'POST' })
}
