import { call } from './client'

// Push notifications are handled by kvn-notify on the backend
// (https://kevinp260.github.io/kvn-notify/reference/endpoints/). Same session
// login and CSRF header as every other API call.
const BASE = '/api/notify'

export interface PushSubscriptionPayload {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export interface NotificationPreference {
  type: string
  description: string
  required: boolean
  channels: Record<string, boolean>
}

export function getVapidPublicKey(): Promise<{ public_key: string }> {
  return call(`${BASE}/vapid-key/`)
}

// The server names the device from the browser's user agent ("Chrome on Android").
export function subscribePush(
  payload: PushSubscriptionPayload,
): Promise<{ id: number; created: boolean }> {
  return call(`${BASE}/subscriptions/`, { method: 'POST', body: JSON.stringify(payload) })
}

export function unsubscribePush(endpoint: string): Promise<null> {
  return call(`${BASE}/subscriptions/`, {
    method: 'DELETE',
    body: JSON.stringify({ endpoint }),
  })
}

// Pushes "Notifications are working" to every device of the logged-in user.
export function sendTestPush(): Promise<{ devices: number }> {
  return call(`${BASE}/test/`, { method: 'POST' })
}

export function getNotificationPreferences(): Promise<{ results: NotificationPreference[] }> {
  return call(`${BASE}/preferences/`)
}

export function setNotificationPreference(
  type: string,
  enabled: boolean,
): Promise<{ results: NotificationPreference[] }> {
  return call(`${BASE}/preferences/`, {
    method: 'POST',
    body: JSON.stringify({ type, channel: 'push', enabled }),
  })
}
