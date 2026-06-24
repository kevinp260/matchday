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

interface PushPayload {
  title: string
  body: string
  url: string
}

self.addEventListener('push', (event) => {
  if (!event.data) return
  const payload = event.data.json() as PushPayload

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: payload.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url ?? '/'

  event.waitUntil(
    (async () => {
      const absoluteTarget = new URL(targetUrl, self.location.origin).href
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
