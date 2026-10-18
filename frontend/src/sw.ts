/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>
}

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// What the backend (kvn-notify) sends; see
// https://kevinp260.github.io/kvn-notify/reference/payload/
interface PushPayload {
  title?: string
  body?: string
  url?: string
  icon?: string
  badge?: string
  // Notifications with the same tag replace each other (e.g. an event's reminders).
  tag?: string
  id?: string
}

function readPayload(data: PushMessageData): PushPayload {
  try {
    return data.json() as PushPayload
  } catch {
    return { body: data.text() }
  }
}

self.addEventListener('push', (event) => {
  if (!event.data) return
  const payload = readPayload(event.data)

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Matchday', {
      body: payload.body ?? '',
      icon: payload.icon || '/icons/icon-192.png',
      // White-on-transparent: Android draws it in the status bar.
      badge: payload.badge || '/icons/badge-96.png',
      tag: payload.tag || payload.id || undefined,
      data: { url: payload.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url ?? '/'

  event.waitUntil(
    (async () => {
      let target = new URL(targetUrl, self.location.origin)
      // Only ever open pages of this app.
      if (target.origin !== self.location.origin) target = new URL('/', self.location.origin)
      const absoluteTarget = target.href
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })

      const exact = windows.find((client) => client.url === absoluteTarget)
      if (exact) {
        await exact.focus()
        return
      }

      const anyWindow = windows[0]
      if (anyWindow && 'navigate' in anyWindow) {
        await anyWindow.focus()
        await anyWindow.navigate(absoluteTarget)
        return
      }

      await self.clients.openWindow(absoluteTarget)
    })(),
  )
})
