export type MaintenanceConcept = {
  id: string
  name: string
  kilometerInterval?: number | null
  dateInterval?: number | null
  expenseCategoryId?: string | null
}

export type TruckConceptStatus = {
  truckId: string
  truckLicensePlate: string
  lastKilometers: number
  lastMaintenanceDate: string
  nextDueKilometers?: number | null
  nextDueDate?: string | null
}

export type CreateMaintenanceConceptDto = {
  name: string
  kilometerInterval?: number | null
  dateInterval?: number | null
  expenseCategoryId: string
}

export type Maintenance = {
  id: string
  maintenanceConceptId: string
  conceptName: string
  type: "Preventive" | "Corrective"
  truckId: string
  truckLicensePlate: string
  tripId?: string | null
  date: string
  kilometers: number
  value?: number | null
  valueUSD?: number | null
  valueBRL?: number | null
  valueUYU?: number | null
  currency?: string | null
  notes?: string | null
  expenseId?: string | null
  installmentCount?: number | null
}

export type CreateMaintenanceDto = {
  type: 0 | 1  // 0 = Preventive, 1 = Corrective
  notes?: string | null
  value?: number | null
  currency?: "BRL" | "USD" | "UYU"
  date: string  // ISO datetime
  kilometers: number
  truckId: string
  tripId?: string | null
  maintenanceConceptId: string
  installmentCount?: number
}
