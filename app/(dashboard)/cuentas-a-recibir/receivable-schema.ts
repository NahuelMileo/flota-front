import { z } from "zod";
import { STANDARD_TERM_ITEMS, sumMoney } from "@/lib/payment-terms";
import type { PaymentTermItem } from "@/types/client";
import type { Receivable } from "@/types/receivable";

/** El back acepta 12 en total; uno queda reservado para el peaje. */
export const MAX_PAYMENTS = 11;

export const MAX_DISCOUNTS = 10;

export const DEFAULT_TOLL_CONCEPT = "Peaje";

const MAX_AMOUNT = 999999999;

const conceptSchema = z.string().trim().max(60, "Máximo 60 caracteres");
const amountSchema = z
  .number({ message: "Escribí un monto" })
  .min(0, "No puede ser negativo")
  .max(MAX_AMOUNT, "El monto es demasiado grande")
  .optional();

/** Los campos que un contrato no usa quedan vacíos: no se validan ni se mandan. */
const isFilled = (line: { amount?: number }) => (line.amount ?? 0) > 0;

const needsConcept = (line: { concept: string; amount?: number }) => !isFilled(line) || line.concept.length >= 2;

const paymentSchema = z
  .object({
    /** Null o ausente en un cobro nuevo. */
    id: z.string().optional(),
    concept: conceptSchema,
    amount: amountSchema,
    dueOn: z.string().optional(),
    /** Si tiene, el monto sigue al flete. Se pierde al escribirlo a mano. */
    percentage: z.number().nullable(),
    /** Lo que ya entró. No se manda: solo limita hasta dónde se puede bajar el monto. */
    collected: z.number(),
  })
  .refine(needsConcept, { message: "Poné un concepto, por ejemplo Adelanto 1", path: ["concept"] })
  .refine((p) => (p.amount ?? 0) >= p.collected, {
    message: "No puede ser menos de lo que ya entró",
    path: ["amount"],
  });

const discountSchema = z
  .object({ concept: conceptSchema, amount: amountSchema })
  .refine(needsConcept, { message: "Poné un concepto, por ejemplo Multa", path: ["concept"] });

export const receivableSchema = z
  .object({
    clientId: z.string().min(1, "El cliente es requerido"),
    truckId: z.string().min(1, "El camión es requerido"),
    dateUtc: z.string().min(1, "La fecha es requerida"),
    currency: z.enum(["USD", "BRL", "UYU"]),
    /** Sin el peaje, como figura en el contrato. La API lo recibe sumado. */
    freightValue: z
      .number({ message: "El valor del flete es requerido" })
      .positive("El valor del flete debe ser mayor a 0")
      .max(MAX_AMOUNT, "El valor del flete es demasiado grande"),
    /** El último es el saldo: lo que queda del flete. */
    payments: z.array(paymentSchema).min(1, "Agregá al menos un cobro").max(MAX_PAYMENTS),
    discounts: z.array(discountSchema).max(MAX_DISCOUNTS),
    // El peaje es un cobro más, pero se edita aparte porque queda fuera de los porcentajes.
    tollId: z.string().optional(),
    tollConcept: z.string(),
    tollAmount: z.number().min(0, "No puede ser negativo").max(MAX_AMOUNT).optional(),
    tollDueOn: z.string().optional(),
    tollCollected: z.number(),
    notes: z.string().max(500, "Máximo 500 caracteres").optional(),
  })
  // Misma regla que valida el back, sin tolerancia: no quedan centavos sueltos.
  .refine((d) => sumMoney([...d.payments, ...d.discounts].map((p) => p.amount)) === sumMoney([d.freightValue]), {
    message: "Los cobros y los descuentos deben sumar el flete",
    path: ["freightValue"],
  })
  // Vacío no se manda; en cero o menos, los demás montos se comieron el flete.
  .refine((d) => (d.payments[d.payments.length - 1].amount ?? 1) > 0, {
    message: "No queda nada por cobrar acá: revisá los montos o quitá este cobro",
    path: ["balance"],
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

/** Sin porcentajes, cada campo es un nombre con su monto y el total es la suma. */
export const isByAmounts = (items: PaymentTermItem[]) => items.every((i) => i.percentage === null);

/** Los campos que pide una forma de cobro, todavía sin montos. */
export function termToForm(items: PaymentTermItem[]) {
  // Con montos, el peaje es un campo más de la lista.
  const byAmounts = isByAmounts(items);
  return {
    payments: items
      .filter((i) => i.kind === "Payment" || (byAmounts && i.kind === "Toll"))
      .map((i) => ({
        concept: i.concept,
        amount: undefined as number | undefined,
        dueOn: "",
        percentage: i.percentage,
        collected: 0,
      })),
    discounts: items
      .filter((i) => i.kind === "Discount")
      .map((i) => ({ concept: i.concept, amount: undefined as number | undefined })),
    tollConcept: items.find((i) => i.kind === "Toll")?.concept ?? DEFAULT_TOLL_CONCEPT,
  };
}

/** Cuenta nueva: arranca con el 70/30 general, hasta que se elija el cliente. */
export function emptyReceivable(values: { truckId?: string; dateUtc?: string } = {}) {
  return {
    clientId: "",
    truckId: values.truckId ?? "",
    dateUtc: values.dateUtc ?? todayIso(),
    currency: "BRL" as const,
    ...termToForm(STANDARD_TERM_ITEMS),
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
    freightValue: sumMoney([receivable.freightValue, -(toll?.amount ?? 0)]),
    payments: receivable.payments
      .filter((p) => !p.isToll)
      .map((p) => ({ id: p.id, concept: p.concept, amount: p.amount, dueOn: p.dueOn ?? "", percentage: null, collected: p.collectedAmount })),
    discounts: receivable.discounts,
    tollId: toll?.id,
    tollConcept: toll?.concept ?? DEFAULT_TOLL_CONCEPT,
    tollAmount: toll?.amount ?? 0,
    tollDueOn: toll?.dueOn ?? "",
    tollCollected: toll?.collectedAmount ?? 0,
    notes: receivable.notes ?? "",
  };
}

/** Lo que espera la API: el peaje va como un cobro más y los opcionales vacíos como null. */
export function toReceivableBody(data: ReceivableFormValues) {
  const payments = data.payments.filter(isFilled).map((p) => ({
    id: p.id ?? null,
    concept: p.concept,
    amount: p.amount!,
    dueOn: p.dueOn || null,
    isToll: false,
  }));
  if (data.tollAmount) {
    payments.push({
      id: data.tollId ?? null,
      concept: data.tollConcept,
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
    freightValue: sumMoney([data.freightValue, data.tollAmount]),
    payments,
    discounts: data.discounts.filter(isFilled).map((d) => ({ concept: d.concept, amount: d.amount! })),
    notes: data.notes?.trim() || null,
  };
}
