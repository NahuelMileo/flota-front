import { z } from "zod";
import { STANDARD_TERM_ITEMS, sumMoney } from "@/lib/payment-terms";
import type { Receivable } from "@/types/receivable";

/** El back acepta 12 en total; uno queda reservado para el peaje. */
export const MAX_PAYMENTS = 11;

const MAX_AMOUNT = 999999999;

const paymentSchema = z
  .object({
    /** Null o ausente en un cobro nuevo. */
    id: z.string().optional(),
    concept: z
      .string()
      .trim()
      .min(2, "Poné un concepto, por ejemplo Adelanto 1")
      .max(60, "Máximo 60 caracteres"),
    amount: z
      .number({ message: "El monto es requerido" })
      .min(0.01, "El monto debe ser mayor a 0")
      .max(MAX_AMOUNT, "El monto es demasiado grande"),
    dueOn: z.string().optional(),
    /** Lo que ya entró. No se manda: solo limita hasta dónde se puede bajar el monto. */
    collected: z.number(),
  })
  .refine((p) => p.amount >= p.collected, {
    message: "No puede ser menos de lo que ya entró",
    path: ["amount"],
  });

export const receivableSchema = z
  .object({
    clientId: z.string().min(1, "El cliente es requerido"),
    truckId: z.string().min(1, "El camión es requerido"),
    dateUtc: z.string().min(1, "La fecha es requerida"),
    currency: z.enum(["USD", "BRL", "UYU"]),
    freightValue: z
      .number({ message: "El valor del flete es requerido" })
      .positive("El valor del flete debe ser mayor a 0")
      .max(MAX_AMOUNT, "El valor del flete es demasiado grande"),
    payments: z.array(paymentSchema).min(1, "Agregá al menos un cobro").max(MAX_PAYMENTS),
    // El peaje es un cobro más, pero se edita aparte porque queda fuera de los porcentajes.
    tollId: z.string().optional(),
    tollAmount: z.number().min(0, "No puede ser negativo").max(MAX_AMOUNT).optional(),
    tollDueOn: z.string().optional(),
    tollCollected: z.number(),
    notes: z.string().max(500, "Máximo 500 caracteres").optional(),
  })
  // Misma regla que valida el back, sin tolerancia: no quedan centavos sueltos.
  .refine((d) => sumMoney([...d.payments.map((p) => p.amount), d.tollAmount]) === sumMoney([d.freightValue]), {
    message: "Los cobros y el peaje deben sumar el valor del flete",
    path: ["freightValue"],
  })
  .refine((d) => (d.tollAmount ?? 0) >= d.tollCollected, {
    message: "No puede ser menos de lo que ya entró",
    path: ["tollAmount"],
  });

export type ReceivableFormValues = z.infer<typeof receivableSchema>;

export function todayIso() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate(),
  ).padStart(2, "0")}`;
}

export const parseMoney = (v: unknown) =>
  v === "" || v === null || v === undefined ? undefined : parseFloat(String(v).replace(",", "."));

/** Cuenta nueva: arranca con el 70/30 general, hasta que se elija el cliente. */
export function emptyReceivable(values: { truckId?: string; dateUtc?: string } = {}) {
  return {
    clientId: "",
    truckId: values.truckId ?? "",
    dateUtc: values.dateUtc ?? todayIso(),
    currency: "BRL" as const,
    payments: STANDARD_TERM_ITEMS.map((i) => ({
      concept: i.concept,
      amount: undefined as unknown as number,
      dueOn: "",
      collected: 0,
    })),
    tollDueOn: "",
    tollCollected: 0,
    notes: "",
  };
}

export function receivableToForm(receivable: Receivable): ReceivableFormValues {
  const toll = receivable.payments.find((p) => p.isToll);
  return {
    clientId: receivable.clientId,
    truckId: receivable.truckId,
    dateUtc: receivable.dateUtc.split("T")[0],
    currency: receivable.currency as ReceivableFormValues["currency"],
    freightValue: receivable.freightValue,
    payments: receivable.payments
      .filter((p) => !p.isToll)
      .map((p) => ({ id: p.id, concept: p.concept, amount: p.amount, dueOn: p.dueOn ?? "", collected: p.collectedAmount })),
    tollId: toll?.id,
    tollAmount: toll?.amount ?? 0,
    tollDueOn: toll?.dueOn ?? "",
    tollCollected: toll?.collectedAmount ?? 0,
    notes: receivable.notes ?? "",
  };
}

/** Lo que espera la API: el peaje va como un cobro más y los opcionales vacíos como null. */
export function toReceivableBody(data: ReceivableFormValues) {
  const payments = data.payments.map((p) => ({
    id: p.id ?? null,
    concept: p.concept,
    amount: p.amount,
    dueOn: p.dueOn || null,
    isToll: false,
  }));
  if (data.tollAmount) {
    payments.push({
      id: data.tollId ?? null,
      concept: "Peaje",
      amount: data.tollAmount,
      dueOn: data.tollDueOn || null,
      isToll: true,
    });
  }
  return {
    clientId: data.clientId,
    truckId: data.truckId,
    dateUtc: data.dateUtc,
    currency: data.currency,
    freightValue: data.freightValue,
    payments,
    notes: data.notes?.trim() || null,
  };
}
