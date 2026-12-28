// No offline cache. Only the signed-in app can retrieve the actual notification.
const role = new URL(self.registration.scope).pathname.split('/')[1]
self.addEventListener('push', (event) => {
  if (event.data?.json()?.role !== role) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows)
        if (client.url.startsWith(self.registration.scope)) client.postMessage({ role })
      await self.registration.showNotification(
        'EV GO · ' + role.charAt(0).toUpperCase() + role.slice(1),
        {
          body: 'New update · အသိပေးချက်အသစ် ရှိပါသည်',
          tag: 'evgo-' + role,
          icon: '/assets/evgo-192.png',
        },
      )
    })(),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const target = windows.find((x) => x.url.startsWith(self.registration.scope))
      if (!target) return self.clients.openWindow(self.registration.scope + '?notifications=1')
      target.postMessage({ role, open: true })
      return target.focus()
    })(),
  )
})
