/* Service worker DUOSPACE: hanya untuk notifikasi push. Tidak menyimpan cache apa pun. */
const IOS = /iPhone|iPad|iPod/.test(self.navigator.userAgent)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    (async () => {
      // Aplikasi sedang terbuka dan terlihat: pengingat sudah tampil di dalamnya, jadi tidak digandakan.
      // iOS wajib selalu menampilkan notifikasi, kalau tidak langganan dicabut.
      if (!IOS && !data.force) {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        if (windows.some((w) => w.visibilityState === 'visible')) return
      }
      await self.registration.showNotification(data.title || 'DUOSPACE', {
        body: data.body || '',
        tag: data.tag || undefined,
        icon: self.registration.scope + 'icons/icon-192.png',
        data: { path: data.path || 'dashboard' },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = self.registration.scope + (event.notification.data?.path || 'dashboard')
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((w) => w.url.startsWith(self.registration.scope))
      if (open) {
        await open.focus()
        if ('navigate' in open) await open.navigate(url).catch(() => undefined)
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
