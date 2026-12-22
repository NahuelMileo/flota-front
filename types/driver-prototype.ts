/*
  Tipos del PROTOTIPO de la app del chofer y la bandeja de pendientes.
  No hay backend: todo vive en el navegador (lib/driver-prototype-store.ts).
  Cuando se haga la versión real, estos tipos se reemplazan por los ResponseDto del back.
*/

export type ProtoTruck = {
  id: string
  licensePlate: string
  color: string
  /** Km con los que arrancó el prototipo (la lectura más vieja conocida). */
  baseKm: number
  /** Última lectura de km confirmada. */
  lastKm: number
}

export type ProtoDriver = {
  id: string
  name: string
  /** Cada chofer tiene un camión asignado fijo: lo que sube cae en ese camión. */
  truckId: string
}

export type ProtoCategory = {
  id: string
  name: string
  /** Si es combustible o ARLA, la bandeja pide los litros. */
  hasLiters?: boolean
}

/** Asignado: lo cargó el administrativo. En curso: el chofer cargó. Terminado: descargó. */
export type ProtoTripStatus = "Assigned" | "InProgress" | "Finished"

export type ProtoTrip = {
  id: string
  driverId: string
  truckId: string
  origin: string
  destination: string
  /** yyyy-MM-dd */
  departureDate: string
  status: ProtoTripStatus
  /** Se completa recién cuando el administrativo confirma la foto de la carga. */
  initialKm?: number
  /** Se completa recién cuando el administrativo confirma la foto de la descarga. */
  finalKm?: number
  startedAt?: string
  finishedAt?: string
}

export type ProtoSubmissionKind = "TripStart" | "Receipt" | "TripEnd"

export type ProtoSubmissionStatus = "Pending" | "Confirmed" | "Rejected"

/** Un envío del chofer. Es lo que cae en la bandeja como pendiente. */
export type ProtoSubmission = {
  id: string
  kind: ProtoSubmissionKind
  driverId: string
  truckId: string
  tripId?: string
  /** ISO con hora. */
  createdAt: string
  /** Foto del comprobante (data URL comprimida). Solo en Receipt. */
  receiptPhoto?: string
  /** Foto del tablero. Obligatoria en inicio/cierre, opcional en comprobante. */
  dashboardPhoto?: string
  note?: string
  status: ProtoSubmissionStatus
  rejectionReason?: string
  reviewedAt?: string
  /** Si es un reenvío de uno rechazado. */
  resendOf?: string
  /** Lo que se registró al confirmar. */
  expenseId?: string
  km?: number
}

export type ProtoCurrency = "BRL" | "USD" | "UYU"

export type ProtoExpense = {
  id: string
  submissionId: string
  truckId: string
  tripId?: string
  /** yyyy-MM-dd */
  date: string
  value: number
  currency: ProtoCurrency
  categoryId: string
  liters?: number
  name?: string
}

export type ProtoOdometerSource = "TripStart" | "TripEnd" | "Receipt"

export type ProtoOdometerReading = {
  id: string
  submissionId: string
  truckId: string
  km: number
  source: ProtoOdometerSource
  expenseId?: string
  tripId?: string
  readAt: string
}

export type ProtoState = {
  version: 1
  trucks: ProtoTruck[]
  drivers: ProtoDriver[]
  categories: ProtoCategory[]
  trips: ProtoTrip[]
  submissions: ProtoSubmission[]
  expenses: ProtoExpense[]
  odometerReadings: ProtoOdometerReading[]
}
