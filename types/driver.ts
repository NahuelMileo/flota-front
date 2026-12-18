/* Espejo de Application/Dtos/Driver del back (portal del chofer y bandeja). */

export type DriverSubmissionKind = "TripStart" | "TripEnd" | "Receipt"
export type DriverSubmissionStatus = "Pending" | "Confirmed" | "Discarded"
export type DriverPhotoKind = "Dashboard" | "Receipt"
export type TripStatus = "Scheduled" | "InProgress" | "Completed" | "Cancelled"

export type DriverTruck = {
  id: string
  licensePlate: string
  color: string | null
  model: string | null
}

export type DriverTrip = {
  id: string
  origin: string
  destination: string
  /** yyyy-MM-dd */
  departureDate: string
  arrivalDate: string | null
  status: TripStatus
}

export type DriverSubmissionSummary = {
  id: string
  kind: DriverSubmissionKind
  status: DriverSubmissionStatus
  createdAtUtc: string
  note: string | null
  reviewNote: string | null
  tripLabel: string | null
}

export type DriverPortal = {
  username: string
  truck: DriverTruck | null
  activeTrip: DriverTrip | null
  pastTrips: DriverTrip[]
  submissions: DriverSubmissionSummary[]
}

export type DriverSubmission = {
  id: string
  kind: DriverSubmissionKind
  status: DriverSubmissionStatus
  createdAtUtc: string
  userId: string
  driverName: string
  truckId: string
  truckLicensePlate: string
  truckColor: string | null
  truckCurrentKm: number | null
  tripId: string | null
  tripOrigin: string | null
  tripDestination: string | null
  tripInitialKm: number | null
  reportedKm: number | null
  confirmedKm: number | null
  note: string | null
  reviewNote: string | null
  /** Egresos cargados desde este comprobante. */
  expenseCount: number
  reviewedAtUtc: string | null
  photos: { id: string; kind: DriverPhotoKind }[]
}

export type Driver = {
  id: string
  username: string
  email: string
  truckId: string | null
  truckLicensePlate: string | null
}
