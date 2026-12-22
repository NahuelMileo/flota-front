"use client"

/*
  Store del PROTOTIPO de choferes + bandeja. Sin backend: el estado vive en localStorage
  de este navegador. Sirve para probar el flujo, no para producción: en la versión real
  cada acción de acá es un endpoint del back (con tenant, rol de chofer y fotos en storage).
*/

import { useSyncExternalStore } from "react"
import type {
  ProtoCurrency,
  ProtoDriver,
  ProtoState,
  ProtoSubmission,
  ProtoSubmissionKind,
  ProtoTrip,
  ProtoTruck,
} from "@/types/driver-prototype"

const STORAGE_KEY = "kilometria-proto-choferes-v2"
const DRIVER_KEY = "kilometria-proto-chofer-actual"

/** Más de esto desde la última lectura se marca para revisar. */
export const MAX_KM_JUMP = 3000

function seed(): ProtoState {
  return {
    version: 1,
    trucks: [
      { id: "t1", licensePlate: "IZA4B21", color: "#2563eb", baseKm: 412300, lastKm: 412300 },
      { id: "t2", licensePlate: "JBK7C55", color: "#16a34a", baseKm: 287950, lastKm: 287950 },
      { id: "t3", licensePlate: "IXR2D80", color: "#d97706", baseKm: 655100, lastKm: 655100 },
      { id: "t4", licensePlate: "KCT9E13", color: "#9333ea", baseKm: 98400, lastKm: 98400 },
    ],
    drivers: [
      { id: "d1", name: "Juan", truckId: "t1" },
      { id: "d2", name: "Carlos", truckId: "t2" },
      { id: "d3", name: "Marcelo", truckId: "t3" },
      { id: "d4", name: "Diego", truckId: "t4" },
    ],
    categories: [
      { id: "c1", name: "Combustible", hasLiters: true },
      { id: "c2", name: "ARLA", hasLiters: true },
      { id: "c3", name: "Mantenimiento" },
      { id: "c4", name: "Peajes" },
      { id: "c5", name: "Repuestos" },
      { id: "c6", name: "Equipamiento" },
      { id: "c7", name: "Otros" },
    ],
    trips: [],
    submissions: [],
    expenses: [],
    odometerReadings: [],
  }
}

const SERVER_STATE = seed()
let state: ProtoState | null = null
let currentDriverId: string | null = null
const listeners = new Set<() => void>()

function load(): ProtoState {
  if (state) return state
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as ProtoState) : null
    state = parsed?.version === 1 ? parsed : seed()
  } catch {
    state = seed()
  }
  return state
}

function emit() {
  for (const l of listeners) l()
}

/** Guarda y avisa. Si no entra en localStorage (fotos), revierte y tira un error legible. */
function commit(next: ProtoState) {
  const prev = state
  state = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    state = prev
    throw new Error("No hay más espacio en el navegador para fotos. Reiniciá los datos del prototipo.")
  }
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Otra pestaña del mismo navegador (ej: chofer en una, administrativo en otra).
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      state = null
      emit()
    }
    if (e.key === DRIVER_KEY) {
      currentDriverId = null
      emit()
    }
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

export function useProtoState(): ProtoState {
  return useSyncExternalStore(subscribe, load, () => SERVER_STATE)
}

function loadDriverId(): string {
  if (currentDriverId) return currentDriverId
  try {
    currentDriverId = localStorage.getItem(DRIVER_KEY) ?? "d1"
  } catch {
    currentDriverId = "d1"
  }
  return currentDriverId
}

/** Qué chofer "soy" en el prototipo. En la versión real sale del login. */
export function useCurrentDriverId(): string {
  return useSyncExternalStore(subscribe, loadDriverId, () => "d1")
}

export function setCurrentDriverId(id: string) {
  currentDriverId = id
  try {
    localStorage.setItem(DRIVER_KEY, id)
  } catch {
    // Solo es una preferencia de la vista.
  }
  emit()
}

export function resetPrototype() {
  commit(seed())
}

// crypto.randomUUID solo existe en contextos seguros (https o localhost): desde el celular
// por http://192.168.x.x no está. getRandomValues sí anda en cualquier contexto.
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")
const nowIso = () => new Date().toISOString()

// ─── Consultas ─────────────────────────────────────────────

export function truckById(s: ProtoState, id: string): ProtoTruck | undefined {
  return s.trucks.find((t) => t.id === id)
}

export function driverById(s: ProtoState, id: string): ProtoDriver | undefined {
  return s.drivers.find((d) => d.id === id)
}

/** Regla: un chofer tiene a lo sumo un viaje sin terminar. */
export function openTripOf(s: ProtoState, driverId: string): ProtoTrip | undefined {
  return s.trips.find((t) => t.driverId === driverId && t.status !== "Finished")
}

export type KmCheck =
  | { ok: true }
  | { ok: false; reason: string; suggestedTruckId?: string }

/**
 * Valida los km del tablero contra la última lectura del camión. Si no encajan pero sí
 * encajan con otro camión, lo sugiere: así se detecta un chofer que subió la foto de otro.
 */
export function checkKm(s: ProtoState, truckId: string, km: number, atIso: string): KmCheck {
  const truck = truckById(s, truckId)
  if (!truck) return { ok: true }
  // Se compara contra las lecturas de ANTES y DESPUÉS de la foto, no contra la última:
  // los pendientes se pueden confirmar en cualquier orden.
  const bounds = (t: ProtoTruck) => {
    const readings = s.odometerReadings.filter((r) => r.truckId === t.id)
    const before = readings.filter((r) => r.readAt <= atIso).map((r) => r.km)
    const after = readings.filter((r) => r.readAt > atIso).map((r) => r.km)
    return { prev: Math.max(t.baseKm, ...before), next: after.length ? Math.min(...after) : Infinity }
  }
  const fits = (t: ProtoTruck) => {
    const { prev, next } = bounds(t)
    return km >= prev && km <= next && km - prev <= MAX_KM_JUMP
  }
  if (fits(truck)) return { ok: true }
  const other = s.trucks.find((t) => t.id !== truckId && fits(t))
  const { prev, next } = bounds(truck)
  const fmt = (n: number) => n.toLocaleString("es-UY")
  const reason =
    km < prev
      ? `Es menos que la lectura anterior del camión (${fmt(prev)} km).`
      : km > next
        ? `Es más que una lectura posterior del camión (${fmt(next)} km).`
        : `Son más de ${fmt(MAX_KM_JUMP)} km desde la lectura anterior (${fmt(prev)} km).`
  return { ok: false, reason, suggestedTruckId: other?.id }
}

// ─── Acciones del administrativo ──────────────────────────

export function assignTrip(input: {
  driverId: string
  origin: string
  destination: string
  departureDate: string
}) {
  const s = load()
  const driver = driverById(s, input.driverId)
  if (!driver) throw new Error("Chofer no encontrado.")
  if (openTripOf(s, driver.id))
    throw new Error(`${driver.name} ya tiene un viaje sin terminar.`)
  const trip: ProtoTrip = {
    id: newId(),
    driverId: driver.id,
    truckId: driver.truckId,
    origin: input.origin.trim(),
    destination: input.destination.trim(),
    departureDate: input.departureDate,
    status: "Assigned",
  }
  commit({ ...s, trips: [trip, ...s.trips] })
}

export function cancelTrip(tripId: string) {
  const s = load()
  const trip = s.trips.find((t) => t.id === tripId)
  if (!trip || trip.status !== "Assigned") throw new Error("Solo se puede cancelar un viaje sin iniciar.")
  commit({ ...s, trips: s.trips.filter((t) => t.id !== tripId) })
}

function bumpTruckKm(trucks: ProtoTruck[], truckId: string, km: number) {
  return trucks.map((t) => (t.id === truckId && km > t.lastKm ? { ...t, lastKm: km } : t))
}

function pendingSubmission(s: ProtoState, id: string): ProtoSubmission {
  const sub = s.submissions.find((x) => x.id === id)
  if (!sub) throw new Error("Pendiente no encontrado.")
  if (sub.status !== "Pending") throw new Error("Este pendiente ya se revisó.")
  return sub
}

/** Confirma la foto de carga o descarga: completa los km del viaje y registra la lectura. */
export function confirmTripKm(submissionId: string, km: number) {
  const s = load()
  const sub = pendingSubmission(s, submissionId)
  if (sub.kind === "Receipt") throw new Error("No es un inicio ni un cierre de viaje.")
  const trip = s.trips.find((t) => t.id === sub.tripId)
  if (!trip) throw new Error("Viaje no encontrado.")
  if (sub.kind === "TripEnd" && trip.initialKm != null && km < trip.initialKm)
    throw new Error("Los km de la descarga no pueden ser menores que los de la carga.")
  if (sub.kind === "TripStart" && trip.finalKm != null && km > trip.finalKm)
    throw new Error("Los km de la carga no pueden ser mayores que los de la descarga.")

  const reviewedAt = nowIso()
  commit({
    ...s,
    trips: s.trips.map((t) =>
      t.id === trip.id ? { ...t, ...(sub.kind === "TripStart" ? { initialKm: km } : { finalKm: km }) } : t
    ),
    trucks: bumpTruckKm(s.trucks, sub.truckId, km),
    submissions: s.submissions.map((x) =>
      x.id === sub.id ? { ...x, status: "Confirmed", reviewedAt, km } : x
    ),
    odometerReadings: [
      {
        id: newId(),
        submissionId: sub.id,
        truckId: sub.truckId,
        km,
        source: sub.kind,
        tripId: trip.id,
        readAt: sub.createdAt,
      },
      ...s.odometerReadings,
    ],
  })
}

/** Confirma un comprobante: crea el egreso y, si mandó tablero, la lectura de km vinculada. */
export function confirmReceipt(
  submissionId: string,
  input: {
    truckId: string
    date: string
    value: number
    currency: ProtoCurrency
    categoryId: string
    liters?: number
    km?: number
    name?: string
  }
) {
  const s = load()
  const sub = pendingSubmission(s, submissionId)
  if (sub.kind !== "Receipt") throw new Error("No es un comprobante.")
  const expenseId = newId()
  const reviewedAt = nowIso()
  const next: ProtoState = {
    ...s,
    expenses: [
      {
        id: expenseId,
        submissionId: sub.id,
        truckId: input.truckId,
        tripId: sub.tripId,
        date: input.date,
        value: input.value,
        currency: input.currency,
        categoryId: input.categoryId,
        liters: input.liters,
        name: input.name?.trim() || undefined,
      },
      ...s.expenses,
    ],
    submissions: s.submissions.map((x) =>
      x.id === sub.id
        ? { ...x, status: "Confirmed", reviewedAt, expenseId, km: input.km, truckId: input.truckId }
        : x
    ),
  }
  if (input.km != null) {
    next.trucks = bumpTruckKm(next.trucks, input.truckId, input.km)
    next.odometerReadings = [
      {
        id: newId(),
        submissionId: sub.id,
        truckId: input.truckId,
        km: input.km,
        source: "Receipt",
        expenseId,
        tripId: sub.tripId,
        readAt: sub.createdAt,
      },
      ...s.odometerReadings,
    ]
  }
  commit(next)
}

export function rejectSubmission(submissionId: string, reason: string) {
  const s = load()
  const sub = pendingSubmission(s, submissionId)
  commit({
    ...s,
    submissions: s.submissions.map((x) =>
      x.id === sub.id ? { ...x, status: "Rejected", rejectionReason: reason.trim(), reviewedAt: nowIso() } : x
    ),
  })
}

// ─── Acciones del chofer ───────────────────────────────────

export function submitFromDriver(input: {
  driverId: string
  kind: ProtoSubmissionKind
  receiptPhoto?: string
  dashboardPhoto?: string
  note?: string
  /** Reenvío de un envío rechazado: no vuelve a cambiar el estado del viaje. */
  resendOf?: string
}) {
  const s = load()
  const driver = driverById(s, input.driverId)
  if (!driver) throw new Error("Chofer no encontrado.")

  if (input.kind === "Receipt" && !input.receiptPhoto) throw new Error("Falta la foto del comprobante.")
  if (input.kind !== "Receipt" && !input.dashboardPhoto) throw new Error("Falta la foto del tablero.")

  let trips = s.trips
  let tripId: string | undefined
  const original = input.resendOf ? s.submissions.find((x) => x.id === input.resendOf) : undefined

  if (original) {
    tripId = original.tripId
  } else if (input.kind === "TripStart") {
    const trip = openTripOf(s, driver.id)
    if (!trip || trip.status !== "Assigned") throw new Error("No tenés un viaje para iniciar.")
    tripId = trip.id
    trips = trips.map((t) => (t.id === trip.id ? { ...t, status: "InProgress", startedAt: nowIso() } : t))
  } else if (input.kind === "TripEnd") {
    const trip = openTripOf(s, driver.id)
    if (!trip || trip.status !== "InProgress") throw new Error("No tenés un viaje en curso.")
    tripId = trip.id
    trips = trips.map((t) => (t.id === trip.id ? { ...t, status: "Finished", finishedAt: nowIso() } : t))
  } else {
    // Un comprobante durante un viaje queda vinculado a ese viaje; fuera de viaje, solo al camión.
    const trip = openTripOf(s, driver.id)
    tripId = trip?.status === "InProgress" ? trip.id : undefined
  }

  const submission: ProtoSubmission = {
    id: newId(),
    kind: input.kind,
    driverId: driver.id,
    truckId: driver.truckId,
    tripId,
    createdAt: nowIso(),
    receiptPhoto: input.receiptPhoto,
    dashboardPhoto: input.dashboardPhoto,
    note: input.note?.trim() || undefined,
    status: "Pending",
    resendOf: input.resendOf,
  }
  commit({ ...s, trips, submissions: [submission, ...s.submissions] })
}

// ─── Fotos ─────────────────────────────────────────────────

/**
 * Achica la foto antes de guardarla: una foto de celular pesa 3-5 MB y localStorage
 * aguanta ~5 MB en total. A 1280px y JPEG 0.7 queda en ~150 KB y se lee bien un ticket.
 */
export async function compressImage(file: File, maxSide = 1280, quality = 0.7): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error("No se pudo leer la imagen."))
      el.src = url
    })
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("No se pudo procesar la imagen.")
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL("image/jpeg", quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ─── Textos ────────────────────────────────────────────────

export const KIND_LABELS: Record<ProtoSubmissionKind, string> = {
  TripStart: "Inicio de viaje (carga)",
  Receipt: "Comprobante",
  TripEnd: "Cierre de viaje (descarga)",
}

export const STATUS_LABELS: Record<ProtoSubmission["status"], string> = {
  Pending: "Pendiente",
  Confirmed: "Confirmado",
  Rejected: "Rechazado",
}

export const STATUS_TONE: Record<ProtoSubmission["status"], string> = {
  Pending: "bg-warning-surface text-warning border-warning-border",
  Confirmed: "bg-success-surface text-success border-success-border",
  Rejected: "bg-danger-surface text-danger border-danger-border",
}

export const TRIP_STATUS_LABELS: Record<ProtoTrip["status"], string> = {
  Assigned: "Asignado",
  InProgress: "En curso",
  Finished: "Terminado",
}

export const TRIP_STATUS_TONE: Record<ProtoTrip["status"], string> = {
  Assigned: "bg-muted text-foreground border-border",
  InProgress: "bg-warning-surface text-warning border-warning-border",
  Finished: "bg-success-surface text-success border-success-border",
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-UY", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function formatKm(km: number) {
  return `${km.toLocaleString("es-UY")} km`
}
