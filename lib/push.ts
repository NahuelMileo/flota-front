import { fetchWithAuth } from "@/lib/api"

/*
  Avisos push de la oficina, por navegador: cada celular o PC se activa por separado.

  - "install": iPhone en Safari. Apple solo entrega push a la app agregada a la pantalla de inicio.
  - "unsupported": el navegador no puede, o la página no es https.
  - "disabled": el servidor no tiene las claves configuradas.
  - "blocked": el usuario negó el permiso; solo se revierte desde los ajustes del navegador.
*/
export type PushState = "loading" | "unsupported" | "install" | "disabled" | "blocked" | "off" | "on"

// Quién activó los avisos en este navegador. Sobrevive al logout: al volver a entrar el mismo
// usuario se reactivan solos, y si entra otro se cortan los del anterior.
const OWNER_KEY = "pushUserId"
const currentUser = () => localStorage.getItem("userId")

let publicKey: string | null = null

function isIos() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
}

function canPush() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/")
  return (await registration?.pushManager.getSubscription()) ?? null
}

async function loadPublicKey() {
  if (publicKey) return publicKey
  const res = await fetchWithAuth("/api/push/public-key")
  if (!res.ok) throw new Error("No se pudo consultar el servidor")
  publicKey = (await res.json()).publicKey
  return publicKey
}

export async function getPushState(): Promise<PushState> {
  if (!canPush()) return isIos() && !window.matchMedia("(display-mode: standalone)").matches ? "install" : "unsupported"
  if (!(await loadPublicKey())) return "disabled"
  if (Notification.permission === "denied") return "blocked"
  const isOn = Notification.permission === "granted" && localStorage.getItem(OWNER_KEY) === currentUser() && (await currentSubscription())
  return isOn ? "on" : "off"
}

function sameKey(subscription: PushSubscription, key: string) {
  const used = subscription.options.applicationServerKey
  if (!used) return true
  return btoa(String.fromCharCode(...new Uint8Array(used))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === key
}

async function subscribe() {
  const key = await loadPublicKey()
  const user = currentUser()
  if (!key || !user) throw new Error("Avisos no disponibles")
  await navigator.serviceWorker.register("/sw.js", { scope: "/" })
  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  // Si cambiaron las claves del servidor, la suscripción vieja ya no sirve.
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { endpoint, keys } = subscription.toJSON()
  const res = await fetchWithAuth("/api/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth }),
  })
  if (!res.ok) throw new Error("No se pudo guardar la suscripción")
  localStorage.setItem(OWNER_KEY, user)
  return registration
}

/** Llamar directo desde el click: Safari no deja pedir el permiso después de un await. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off"
  const registration = await subscribe()
  await registration.showNotification("Avisos activados", {
    body: "Así te va a llegar cuando un chofer mande algo.",
    icon: "/icon-192.png",
    badge: "/badge-96.png",
  })
  return "on"
}

async function unsubscribe() {
  if (!canPush()) return
  const subscription = await currentSubscription()
  if (!subscription) return
  // Primero el navegador: aunque el pedido falle, el servidor la borra sola en el próximo envío.
  await subscription.unsubscribe()
  await fetchWithAuth("/api/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint: subscription.endpoint }) })
}

export async function disablePush() {
  localStorage.removeItem(OWNER_KEY)
  await unsubscribe()
}

/** Al cerrar sesión: este equipo deja de recibir, pero se acuerda para cuando vuelva a entrar. */
export async function pausePush() {
  await unsubscribe().catch(() => {})
}

/** Al entrar al panel: renueva la suscripción de este usuario o corta la de otro. */
export function syncPush(): Promise<void> {
  syncing ??= runSync().finally(() => {
    syncing = null
  })
  return syncing
}

let syncing: Promise<void> | null = null

async function runSync() {
  if (!canPush() || Notification.permission !== "granted") return
  const owner = localStorage.getItem(OWNER_KEY)
  if (!owner) return
  if (owner === currentUser()) await subscribe()
  else await disablePush()
}
