"use client";

import { Plus, Split, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePaymentTerms } from "@/hooks/use-payment-terms";
import { formatCurrency2, type DisplayCurrency } from "@/lib/format";
import {
  STANDARD_TERM_ITEMS,
  formatPercentage,
  roundMoney,
  splitByPercentages,
  splitConcept,
  sumMoney,
} from "@/lib/payment-terms";
import type { PaymentTermItem } from "@/types/client";
import { MAX_PAYMENTS, parseMoney, type ReceivableFormValues } from "./receivable-schema";

const STANDARD = "standard";
const CUSTOM = "custom";

const isNumber = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);

/**
 * Flete, peaje y la lista de cobros. Mientras no se toquen los montos a mano, el flete se
 * reparte solo según la forma de cobro; después manda lo que se escribió y acá se avisa
 * cuánto falta o sobra.
 */
export function PaymentsEditor({
  form,
  isEditing,
}: {
  form: UseFormReturn<ReceivableFormValues>;
  isEditing: boolean;
}) {
  const {
    control,
    register,
    setValue,
    getValues,
    formState: { errors },
  } = form;
  const { fields, append, insert, remove, replace } = useFieldArray({ control, name: "payments", keyName: "key" });
  const [clientId, currency, freight, toll, payments] = useWatch({
    control,
    name: ["clientId", "currency", "freightValue", "tollAmount", "payments"],
  });
  const { terms } = usePaymentTerms(clientId);

  // La forma elegida, atada al cliente: al cambiar de cliente vuelve a la suya por defecto.
  const [choice, setChoice] = useState<{ clientId: string; termId: string } | null>(null);
  const [isCustom, setIsCustom] = useState(isEditing);
  // Con el flete vacío se pueden cargar las partes y que se complete solo.
  const freightTyped = useRef(isEditing);

  const chosen = choice?.clientId === clientId ? terms?.find((t) => t.id === choice.termId) : undefined;
  const term = chosen ?? terms?.[0];
  const items: PaymentTermItem[] = term?.items ?? STANDARD_TERM_ITEMS;
  const hasCollected = payments.some((p) => p.collected > 0) || getValues("tollCollected") > 0;

  const money = (value: number) => formatCurrency2(value, currency as DisplayCurrency);
  const assigned = sumMoney([...payments.map((p) => p.amount), toll]);
  const difference = isNumber(freight) ? sumMoney([freight, -assigned]) : 0;
  const base = isNumber(freight) ? sumMoney([freight, -(toll || 0)]) : 0;

  function applyItems(next: PaymentTermItem[]) {
    const { freightValue, tollAmount, payments: current } = getValues();
    const amounts = isNumber(freightValue)
      ? splitByPercentages(Math.max(0, freightValue - (tollAmount || 0)), next.map((i) => i.percentage))
      : null;
    replace(
      next.map((item, i) => ({
        concept: item.concept,
        // Sin flete todavía no hay monto: el campo queda vacío y lo exige la validación.
        amount: amounts ? amounts[i] : (undefined as unknown as number),
        dueOn: current[i]?.dueOn ?? "",
        collected: 0,
      })),
    );
    setIsCustom(false);
  }

  // Las formas llegan después de elegir el cliente. Se aplican una vez por cliente, y nunca
  // sobre montos que alguien ya escribió.
  useEffect(() => {
    if (terms && !isCustom) applyItems(terms[0]?.items ?? STANDARD_TERM_ITEMS);
    // Solo cuando llegan las formas: si dependiera del resto, pisaría lo que se escribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terms]);

  function redistribute() {
    if (!isCustom) applyItems(items.map((item, i) => ({ ...item, concept: getValues(`payments.${i}.concept`) ?? item.concept })));
  }

  /** Alguien tocó los montos: deja de repartirse solo y, si el flete estaba vacío, lo sigue. */
  function afterManualChange() {
    setIsCustom(true);
    if (freightTyped.current) return;
    const { payments: current, tollAmount } = getValues();
    setValue("freightValue", sumMoney([...current.map((p) => p.amount), tollAmount]), { shouldValidate: true });
  }

  function splitPayment(index: number) {
    const payment = getValues(`payments.${index}`);
    const amount = payment.amount || 0;
    // Si ya entró una parte, el corte va justo ahí: lo cobrado de un lado, lo que falta del otro.
    const first = payment.collected > 0 ? payment.collected : roundMoney(amount / 2);
    const [name, second] = splitConcept(payment.concept, getValues("payments").map((p) => p.concept));
    setValue(`payments.${index}.concept`, name);
    setValue(`payments.${index}.amount`, first, { shouldValidate: true });
    insert(index + 1, { concept: second, amount: sumMoney([amount, -first]), dueOn: "", collected: 0 }, { shouldFocus: false });
    afterManualChange();
  }

  // El ajuste va al último cobro que lo aguante sin quedar por debajo de lo que ya entró.
  const adjustable = payments.findLastIndex((p) => {
    const next = sumMoney([p.amount, difference]);
    return next > 0 && next >= p.collected;
  });

  const termOptions = [
    ...(terms?.length ? terms.map((t) => ({ label: t.name, value: t.id })) : [{ label: "70/30 (general)", value: STANDARD }]),
    ...(isCustom ? [{ label: "Personalizada", value: CUSTOM }] : []),
  ];

  return (
    <>
      <Field>
        <Label>Valor del flete *</Label>
        <Input
          {...register("freightValue", {
            setValueAs: parseMoney,
            onChange: (e) => {
              freightTyped.current = isNumber(parseMoney(e.target.value));
              redistribute();
            },
          })}
          type="number"
          step="0.01"
          placeholder="12200"
        />
        <FieldDescription>Con el peaje incluido. Si lo dejás vacío, es la suma de los cobros.</FieldDescription>
        <FieldError errors={[errors.freightValue]} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field>
          <Label>Peaje</Label>
          <Input
            {...register("tollAmount", {
              setValueAs: parseMoney,
              onChange: () => (isCustom ? afterManualChange() : redistribute()),
            })}
            type="number"
            step="0.01"
            placeholder="0"
          />
          <FieldError errors={[errors.tollAmount]} />
        </Field>
        <Field>
          <Label>Se cobra el (opcional)</Label>
          <Input {...register("tollDueOn")} type="date" />
        </Field>
      </div>

      {/* Con plata ya cobrada no se ofrece: aplicar otra forma reemplaza todos los cobros. */}
      {!hasCollected && (
        <Field>
          <Label>Forma de cobro</Label>
          <Select
            items={termOptions}
            value={isCustom ? CUSTOM : (term?.id ?? STANDARD)}
            onValueChange={(value) => {
              if (!value || value === CUSTOM) return;
              setChoice({ clientId, termId: value });
              applyItems(terms?.find((t) => t.id === value)?.items ?? STANDARD_TERM_ITEMS);
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {termOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>
            {terms?.length === 0
              ? "Este cliente no tiene formas de cobro propias. Se cargan en Clientes."
              : "Reparte el flete sin el peaje. Los cambios de abajo valen solo para esta cuenta."}
          </FieldDescription>
        </Field>
      )}

      <section>
        <h3 className="border-b pb-2 font-semibold">Cobros</h3>
        <ul className="divide-y">
          {fields.map((field, index) => {
            const payment = payments[index];
            const rowErrors = errors.payments?.[index];
            const collected = field.collected;
            return (
              <li key={field.key} className="space-y-2 py-3">
                <div className="flex items-center gap-1">
                  <Input
                    {...register(`payments.${index}.concept`)}
                    aria-label={`Concepto del cobro ${index + 1}`}
                    placeholder="Adelanto 1"
                    maxLength={60}
                    className="font-medium"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Partir ${payment?.concept || "el cobro"} en dos`}
                    title="Partir en dos"
                    disabled={
                      fields.length >= MAX_PAYMENTS || !payment || !((payment.amount || 0) >= 0.02) || collected >= payment.amount
                    }
                    onClick={() => splitPayment(index)}
                  >
                    <Split className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${payment?.concept || "el cobro"}`}
                    title={collected > 0 ? "Ya entró plata: primero deshacé el cobro" : "Quitar"}
                    disabled={fields.length === 1 || collected > 0}
                    onClick={() => {
                      remove(index);
                      afterManualChange();
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field>
                    <Label htmlFor={`payment-amount-${field.key}`} className="text-xs text-muted-foreground tabular-nums">
                      Monto
                      {base > 0 && isNumber(payment?.amount) && ` · ${formatPercentage((payment.amount / base) * 100)}`}
                    </Label>
                    <Input
                      id={`payment-amount-${field.key}`}
                      {...register(`payments.${index}.amount`, { setValueAs: parseMoney, onChange: afterManualChange })}
                      type="number"
                      step="0.01"
                    />
                  </Field>
                  <Field>
                    <Label htmlFor={`payment-due-${field.key}`} className="text-xs text-muted-foreground">
                      Se cobra el (opcional)
                    </Label>
                    <Input id={`payment-due-${field.key}`} {...register(`payments.${index}.dueOn`)} type="date" />
                  </Field>
                </div>
                {collected > 0 && (
                  <p className="text-xs text-success tabular-nums">Ya entraron {money(collected)}</p>
                )}
                <FieldError errors={[rowErrors?.concept, rowErrors?.amount]} />
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={fields.length >= MAX_PAYMENTS}
            onClick={() => {
              // Lo que falta repartir ya viene puesto: es lo que casi siempre se quiere agregar.
              append({
                concept: "",
                amount: difference > 0 ? difference : (undefined as unknown as number),
                dueOn: "",
                collected: 0,
              });
              afterManualChange();
            }}
          >
            <Plus className="h-4 w-4" />
            Agregar cobro
          </Button>
          <p className="text-sm tabular-nums" role="status">
            {difference === 0 ? (
              <span className="text-muted-foreground">Total {money(assigned)}</span>
            ) : (
              <span className="font-medium text-warning">
                {difference > 0 ? "Faltan repartir" : "Sobran"} {money(Math.abs(difference))}
              </span>
            )}
          </p>
        </div>
        {difference !== 0 && adjustable >= 0 && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="mt-1 px-0"
            onClick={() => {
              setValue(`payments.${adjustable}.amount`, sumMoney([payments[adjustable].amount, difference]), {
                shouldValidate: true,
              });
              setIsCustom(true);
            }}
          >
            {difference > 0 ? "Sumarlo a" : "Restarlo de"} {payments[adjustable].concept || `cobro ${adjustable + 1}`}
          </Button>
        )}
      </section>
    </>
  );
}
