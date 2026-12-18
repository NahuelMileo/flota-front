// Service worker mínimo: solo avisos push. No cachea nada a propósito, para que un deploy nuevo
// nunca quede tapado por una versión vieja de la app.
self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("push", (event) => {
  let data = {}
  try {
    data = event.data?.json() ?? {}
  } catch {
    // Igual hay que mostrar algo: Safari quita el permiso si llega un push sin aviso visible.
  }
  event.waitUntil(
    self.registration.showNotification(data.title ?? "Kilometría", {
      body: data.body ?? "Hay algo nuevo para revisar",
      tag: data.tag,
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      data: { url: data.url ?? "/dashboard" },
    })
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? "/dashboard", self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil(
    (async () => {
      const [client] = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
      if (client) {
        try {
          await client.focus()
          await client.navigate(url.href)
          return
        } catch {
          // La pestaña no está bajo este service worker: se abre una nueva.
        }
      }
      await self.clients.openWindow(url.href)
    })()
  )
})
