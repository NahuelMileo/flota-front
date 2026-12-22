"use client"

/*
  Store del PROTOTIPO del rework de costos fijos. Sin backend: el estado vive en
  localStorage de este navegador. Sirve para probar cómo se usa, no para producción: en
  la versión real cada acción es un endpoint del back (con tenant y egresos generados).

  La diferencia con el módulo actual: acá no se copian celdas por adelantado. El costo es
  una regla (desde, hasta, historial de montos) y cada mes se calcula con `cellFor`.
*/

import { useSyncExternalStore } from "react"
import type {
  ProtoCell,
  ProtoCostsState,
  ProtoRecurringCost,
  ProtoTruck,
  YearMonth,
} from "@/types/costs-prototype"

const STORAGE_KEY = "kilometria-proto-costos-v2"

// ---------------------------------------------------------------------------
// Meses

export function ym(year: number, month: number): YearMonth {
  return `${year}-${String(month).padStart(2, "0")}`
}

export function parseYm(value: YearMonth): { year: number; month: number } {
  const [y, m] = value.split("-").map(Number)
  return { year: y, month: m }
}

export function addMonths(value: YearMonth, count: number): YearMonth {
  const { year, month } = parseYm(value)
  const index = year * 12 + (month - 1) + count
  return ym(Math.floor(index / 12), (index % 12) + 1)
}

/** Cantidad de meses entre dos, contando los dos extremos. */
export function monthsBetween(from: YearMonth, to: YearMonth): number {
  const a = parseYm(from)
  const b = parseYm(to)
  return (b.year - a.year) * 12 + (b.month - a.month) + 1
}

export function currentYm(): YearMonth {
  const now = new Date()
  return ym(now.getFullYear(), now.getMonth() + 1)
}

const MONTH_NAMES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
const MONTH_NAMES_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

export function formatYm(value: YearMonth): string {
  const { year, month } = parseYm(value)
  return `${MONTH_NAMES[month - 1]} ${year}`
}

export function formatYmLong(value: YearMonth): string {
  const { year, month } = parseYm(value)
  return `${MONTH_NAMES_LONG[month - 1]} ${year}`
}

// ---------------------------------------------------------------------------
// Reglas

export function amountAt(cost: ProtoRecurringCost, month: YearMonth): number {
  let amount = cost.amounts[0]?.amount ?? 0
  for (const change of cost.amounts) {
    if (change.from <= month) amount = change.amount
  }
  return amount
}

export function isActiveIn(cost: ProtoRecurringCost, month: YearMonth): boolean {
  if (month < cost.start) return false
  return cost.end === null || month <= cost.end
}

export function cellFor(cost: ProtoRecurringCost, month: YearMonth): ProtoCell | null {
  if (!isActiveIn(cost, month)) return null
  const override = cost.overrides[month]
  const paidAmount = cost.payments[month]
  const ruleAmount = override?.amount ?? amountAt(cost, month)
  return {
    month,
    amount: paidAmount ?? ruleAmount,
    paid: paidAmount !== undefined,
    overridden: override?.amount !== undefined,
    installmentNumber: cost.kind === "installments" ? monthsBetween(cost.start, month) : undefined,
  }
}

/** Meses en los que el costo cobra, desde el inicio hasta el fin o hasta `until`, lo que llegue antes. */
export function activeMonths(cost: ProtoRecurringCost, until: YearMonth): YearMonth[] {
  const last = cost.end !== null && cost.end < until ? cost.end : until
  const months: YearMonth[] = []
  for (let m = cost.start; m <= last; m = addMonths(m, 1)) {
    if (isActiveIn(cost, m)) months.push(m)
  }
  return months
}

export function installmentCount(cost: ProtoRecurringCost): number | null {
  if (cost.kind !== "installments" || cost.end === null) return null
  return monthsBetween(cost.start, cost.end)
}

/** Parte de un costo de empresa que le toca a cada camión. */
export function shareFor(cost: ProtoRecurringCost, amount: number, truckCount: number): number {
  if (cost.truckId !== null || truckCount === 0) return amount
  return Math.round((amount / truckCount) * 100) / 100
}

/** Meses pagados que quedarían afuera si el costo terminara en `end`. */
export function paidAfter(cost: ProtoRecurringCost, end: YearMonth): YearMonth[] {
  return Object.keys(cost.payments).filter((m) => m > end).sort()
}

/** Meses pagados desde `from` (no se tocan al cambiar el monto). */
export function paidFrom(cost: ProtoRecurringCost, from: YearMonth): YearMonth[] {
  return Object.keys(cost.payments).filter((m) => m >= from).sort()
}

// ---------------------------------------------------------------------------
// Datos de ejemplo

function seed(): ProtoCostsState {
  const trucks: ProtoTruck[] = [
    { id: "t1", licensePlate: "IZA4B21", color: "#2563eb", estimatedMonthlyKm: 9000 },
    { id: "t2", licensePlate: "JBK7C55", color: "#16a34a", estimatedMonthlyKm: 8000 },
    { id: "t3", licensePlate: "IXR2D80", color: "#d97706", estimatedMonthlyKm: 10000 },
  ]

  const base = (c: Omit<ProtoRecurringCost, "overrides" | "payments">): ProtoRecurringCost => ({
    ...c,
    overrides: {},
    payments: {},
  })

  const costs: ProtoRecurringCost[] = [
    base({
      id: "c1", name: "Seguro", category: "Seguro", truckId: "t1", kind: "fixed",
      start: "2021-03", end: null,
      amounts: [{ from: "2021-03", amount: 850 }, { from: "2025-03", amount: 980 }],
    }),
    base({
      id: "c2", name: "Consorcio MQ", category: "Consorcio", truckId: "t1", kind: "installments", start: "2022-06", end: "2027-05",
      amounts: [{ from: "2022-06", amount: 4200 }],
    }),
    base({
      id: "c3", name: "Rastreador", category: "Rastreo", truckId: null, kind: "fixed",
      start: "2023-01", end: null, amounts: [{ from: "2023-01", amount: 270 }],
    }),
    base({
      id: "c4", name: "Contador", category: "Administración", truckId: null, kind: "fixed", start: "2022-01", end: null, amounts: [{ from: "2022-01", amount: 1500 }],
    }),
    base({
      id: "c5", name: "Seguro", category: "Seguro", truckId: "t2", kind: "fixed",
      start: "2024-05", end: null, amounts: [{ from: "2024-05", amount: 920 }],
    }),
    base({
      id: "c6", name: "Financiamiento BNDES", category: "Financiamiento", truckId: "t2", kind: "installments", start: "2025-02", end: "2029-01", amounts: [{ from: "2025-02", amount: 5100 }],
    }),
    base({
      id: "c8", name: "Seguro", category: "Seguro", truckId: "t3", kind: "fixed",
      start: "2023-09", end: null, amounts: [{ from: "2023-09", amount: 790 }],
    }),
  ]

  // Excepciones para que se vean en la tabla.
  costs[6].overrides["2026-08"] = { amount: 860 }

  // Todo lo anterior al mes actual, pagado.
  const today = currentYm()
  for (const cost of costs) {
    for (const m of activeMonths(cost, addMonths(today, -1))) {
      const cell = cellFor(cost, m)
      if (cell) cost.payments[m] = cell.amount
    }
  }

  return { version: 1, trucks, costs }
}

// ---------------------------------------------------------------------------
// Store

let state: ProtoCostsState | null = null
const listeners = new Set<() => void>()

function load(): ProtoCostsState {
  if (state) return state
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        state = JSON.parse(raw) as ProtoCostsState
        return state
      }
    } catch {
      // Estado roto: se vuelve a sembrar.
    }
  }
  state = seed()
  return state
}

function commit(next: ProtoCostsState) {
  state = next
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const serverSnapshot = seed()

export function useCostsProto(): ProtoCostsState {
  return useSyncExternalStore(subscribe, load, () => serverSnapshot)
}

function updateCost(id: string, fn: (cost: ProtoRecurringCost) => ProtoRecurringCost) {
  const current = load()
  commit({ ...current, costs: current.costs.map((c) => (c.id === id ? fn(c) : c)) })
}

export const costsProto = {
  reset() {
    commit(seed())
  },

  add(cost: Omit<ProtoRecurringCost, "id" | "overrides" | "payments">, markPastAsPaid: boolean) {
    const created: ProtoRecurringCost = {
      ...cost,
      id: `c${Date.now()}`,
      overrides: {},
      payments: {},
    }
    if (markPastAsPaid) {
      for (const m of activeMonths(created, addMonths(currentYm(), -1))) {
        created.payments[m] = amountAt(created, m)
      }
    }
    const current = load()
    commit({ ...current, costs: [...current.costs, created] })
    return created
  },

  rename(id: string, name: string, category: string) {
    updateCost(id, (c) => ({ ...c, name, category }))
  },

  /** "Desde este mes vale X". Lo pagado no se toca: tiene el monto congelado. */
  changeAmountFrom(id: string, from: YearMonth, amount: number) {
    updateCost(id, (c) => {
      const amounts = c.amounts.filter((a) => a.from < from)
      amounts.push({ from: from < c.start ? c.start : from, amount })
      return { ...c, amounts }
    })
  },

  /** Último mes que se cobra. null = vuelve a ser sin fin. */
  end(id: string, end: YearMonth | null) {
    updateCost(id, (c) => ({ ...c, end }))
  },

  remove(id: string) {
    const current = load()
    commit({ ...current, costs: current.costs.filter((c) => c.id !== id) })
  },

  setPaid(id: string, month: YearMonth, paid: boolean) {
    updateCost(id, (c) => {
      const payments = { ...c.payments }
      if (paid) {
        const cell = cellFor(c, month)
        if (cell) payments[month] = cell.amount
      } else {
        delete payments[month]
      }
      return { ...c, payments }
    })
  },

  /** Monto solo para ese mes. null = vuelve al de la regla. */
  setMonthAmount(id: string, month: YearMonth, amount: number | null) {
    updateCost(id, (c) => {
      const overrides = { ...c.overrides }
      if (amount === null) delete overrides[month]
      else overrides[month] = { amount }
      return { ...c, overrides }
    })
  },

}
