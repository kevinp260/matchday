import { useCallback, useEffect, useState } from 'react'
import { getVapidPublicKey, sendTestPush, subscribePush, unsubscribePush } from '../api/push'

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const base64Safe = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64Safe)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i)
  }
  return output
}

function isIosSafari(): boolean {
  return /iPad|iPhone|iPod/.test(window.navigator.userAgent) && !('MSStream' in window)
}

function isStandalone(): boolean {
  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    navigatorWithStandalone.standalone === true
  )
}

export type PushSupportStatus = 'unsupported' | 'ios-needs-install' | 'ready'

function getSupportStatus(): PushSupportStatus {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported'
  if (isIosSafari() && !isStandalone()) return 'ios-needs-install'
  return 'ready'
}

export function usePushNotifications() {
  const [status] = useState<PushSupportStatus>(getSupportStatus)
  const [permission, setPermission] = useState<NotificationPermission>(
    status === 'unsupported' ? 'denied' : Notification.permission,
  )
  const [subscribed, setSubscribed] = useState(false)
  const [loading, setLoading] = useState(status === 'ready')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (status !== 'ready') return
    navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setSubscribed(subscription !== null))
      .catch(() => setSubscribed(false))
      .finally(() => setLoading(false))
  }, [status])

  const enable = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      if (result !== 'granted') {
        throw new Error('Notifications permission was not granted.')
      }

      const registration = await navigator.serviceWorker.ready
      const { public_key } = await getVapidPublicKey()
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(public_key),
      })

      const raw = subscription.toJSON()
      await subscribePush({
        endpoint: raw.endpoint as string,
        keys: { p256dh: raw.keys?.p256dh ?? '', auth: raw.keys?.auth ?? '' },
      })
      setSubscribed(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enable notifications.')
    } finally {
      setLoading(false)
    }
  }, [])

  const disable = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) {
        await unsubscribePush(subscription.endpoint)
        await subscription.unsubscribe()
      }
      setSubscribed(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disable notifications.')
    } finally {
      setLoading(false)
    }
  }, [])

  const [testMessage, setTestMessage] = useState<string | null>(null)

  const sendTest = useCallback(async () => {
    setError(null)
    setTestMessage(null)
    setLoading(true)
    try {
      const { devices } = await sendTestPush()
      setTestMessage(
        devices === 1
          ? 'Test sent. It should arrive in a few seconds.'
          : `Test sent to your ${devices} devices. It should arrive in a few seconds.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send a test notification.')
    } finally {
      setLoading(false)
    }
  }, [])

  return {
    status,
    permission,
    subscribed,
    loading,
    error,
    testMessage,
    enable,
    disable,
    sendTest,
  }
}
