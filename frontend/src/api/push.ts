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

// Stop this browser receiving pushes: the server forgets the device and the
// browser drops its subscription. Run before logging out, while the session
// still says whose device it is, so the next person on this browser does not
// get the last one's notifications. Never waits long: no permission means
// nothing was ever subscribed, and a missing service worker gives up after 3s.
export async function forgetThisBrowser(): Promise<void> {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return
  if (Notification.permission !== 'granted') return
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
  ])
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  try {
    await unsubscribePush(subscription.endpoint)
  } finally {
    await subscription.unsubscribe()
  }
}
