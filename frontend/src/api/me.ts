import { call } from './client'
import type { PreferredFoot } from './teams'

const BASE = '/api'

export interface Me {
  id: string
  email: string
  name: string
  preferred_foot: PreferredFoot
  has_usable_password: boolean
}

export interface MeUpdate {
  name?: string
  preferred_foot?: PreferredFoot
}

export function getMe(): Promise<Me> {
  return call(`${BASE}/me/`)
}

export function updateMe(payload: MeUpdate): Promise<Me> {
  return call(`${BASE}/me/`, { method: 'PATCH', body: JSON.stringify(payload) })
}
