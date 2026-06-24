import { call } from './client'

const BASE = '/api'

export interface PushSubscriptionPayload {
  endpoint: string
  keys: { p256dh: string; auth: string }
  user_agent?: string
}

export interface PushSubscriptionRecord {
  id: string
  endpoint: string
  created_at: string
}

export function getVapidPublicKey(): Promise<{ public_key: string }> {
  return call(`${BASE}/push/public-key/`)
}

export function subscribePush(payload: PushSubscriptionPayload): Promise<PushSubscriptionRecord> {
  return call(`${BASE}/push/subscribe/`, { method: 'POST', body: JSON.stringify(payload) })
}

export function unsubscribePush(endpoint: string): Promise<void> {
  return call(`${BASE}/push/unsubscribe/`, {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  })
}
