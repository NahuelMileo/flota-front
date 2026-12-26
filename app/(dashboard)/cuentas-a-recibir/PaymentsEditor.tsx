"use client";

import { Plus, Split, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFieldArray, useWatch, type FieldError as RhfError, type UseFormReturn } from "react-hook-form";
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
import { STANDARD_TERM_ITEMS, formatPercentage, roundMoney, splitConcept, sumMoney } from "@/lib/payment-terms";
import type { PaymentTermItem } from "@/types/client";
import { MAX_DISCOUNTS, MAX_PAYMENTS, isByAmounts, parseMoney, termToForm, type ReceivableFormValues } from "./receivable-schema";

const STANDARD = "standard";
const SAVED = "saved";

const isNumber = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);

/**
 * Los cobros de una cuenta. Con una forma de cobro "Con montos" (y siempre al editar) son
 * nombres con su plata y el total es la suma. Por porcentaje se escribe el flete, cada cobro
 * sale de ahí, el último es lo que queda y el peaje se suma aparte.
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
    resetField,
    getValues,
    formState: { errors, isSubmitted },
  } = form;
  const { fields, insert, remove, replace } = useFieldArray({ control, name: "payments", keyName: "key" });
  const discountFields = useFieldArray({ control, name: "discounts", keyName: "key" });
  const [clientId, currency, freight, toll, tollConcept, payments, discounts] = useWatch({
    control,
    name: ["clientId", "currency", "freightValue", "tollAmount", "tollConcept", "payments", "discounts"],
  });
  const { terms } = usePaymentTerms(clientId);

  // La forma elegida, atada al cliente: al cambiar de cliente vuelve a la suya por defecto.
  const [choice, setChoice] = useState<{ clientId: string; termId: string } | null>(null);
  const [byAmounts, setByAmounts] = useState(isEditing);
  const [isAuto, setIsAuto] = useState(!isEditing);
  // Con montos escritos a mano, que lleguen las formas del cliente no los pisa.
  const touched = useRef(isEditing);
  // Con el flete vacío se pueden cargar todas las partes y que se complete solo.
  const freightTyped = useRef(false);

  const chosen = choice?.clientId === clientId ? terms?.find((t) => t.id === choice.termId) : undefined;
  const term = chosen ?? terms?.[0];
  const hasCollected = payments.some((p) => p.collected > 0) || getValues("tollCollected") > 0;

  const money = (value: number) => formatCurrency2(value, currency as DisplayCurrency);
  const lastIndex = payments.length - 1;
  const expectedBalance = isNumber(freight)
    ? sumMoney([freight, ...payments.slice(0, -1).map((p) => -(p.amount || 0)), ...discounts.map((d) => -(d.amount || 0))])
    : null;
  const difference = expectedBalance === null ? 0 : sumMoney([expectedBalance, -(payments[lastIndex]?.amount || 0)]);
  const discountTotal = sumMoney(discounts.map((d) => d.amount));
  const balanceError = (errors as { balance?: RhfError }).balance;

  function recalculate(auto = isAuto) {
    const { payments: rows, discounts: discountRows, freightValue } = getValues();
    const last = rows.length - 1;
    rows.forEach((row, i) => {
      if (i === last || row.percentage === null) return;
      row.amount = isNumber(freightValue) ? roundMoney((freightValue * row.percentage) / 100) : undefined;
      setValue(`payments.${i}.amount`, row.amount);
    });
    const taken = sumMoney([...rows.slice(0, -1).map((p) => p.amount), ...discountRows.map((d) => d.amount)]);
    if (auto) {
      setValue(`payments.${last}.amount`, isNumber(freightValue) ? sumMoney([freightValue, -taken]) : undefined, {
        shouldValidate: isSubmitted,
      });
    } else if (!freightTyped.current) {
      setValue("freightValue", sumMoney([taken, rows[last].amount]), { shouldValidate: isSubmitted });
    }
  }

  function applyItems(items: PaymentTermItem[]) {
    const { payments: rows, discounts: discountRows, tollConcept: concept } = termToForm(items);
    const current = getValues("payments");
    replace(rows.map((row, i) => ({ ...row, dueOn: current[i]?.dueOn ?? "" })));
    discountFields.replace(discountRows);
    setValue("tollConcept", concept);
    touched.current = false;
    const amounts = isByAmounts(items);
    if (amounts !== byAmounts) {
      setByAmounts(amounts);
      // El flete y el peaje solo se escriben en uno de los dos modos: no pueden quedar escondidos.
      freightTyped.current = false;
      resetField("freightValue", { defaultValue: undefined });
      resetField("tollAmount", { defaultValue: undefined });
      resetField("tollDueOn", { defaultValue: "" });
    }
    setIsAuto(!amounts);
    recalculate(!amounts);
  }

  useEffect(() => {
    if (terms && !touched.current) applyItems(terms[0]?.items ?? STANDARD_TERM_ITEMS);
    // Solo cuando llegan las formas: si dependiera del resto, pisaría lo que se escribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terms]);

  function onAmountTyped(index: number, value: number | undefined) {
    touched.current = true;
    setValue(`payments.${index}.percentage`, null);
    if (index !== lastIndex) return recalculate();
    // Escribir el saldo sirve de control contra el contrato. Vacío o igual al calculado,
    // vuelve a calcularse solo.
    const auto = freightTyped.current && value === expectedBalance;
    setIsAuto(auto);
    recalculate(auto);
  }

  function splitPayment(index: number) {
    touched.current = true;
    const payment = getValues(`payments.${index}`);
    const amount = payment.amount || 0;
    // Si ya entró una parte, el corte va justo ahí: lo cobrado de un lado, lo que falta del otro.
    const first = payment.collected > 0 ? payment.collected : roundMoney(amount / 2);
    const [name, second] = splitConcept(payment.concept, getValues("payments").map((p) => p.concept));
    setValue(`payments.${index}.concept`, name);
    setValue(`payments.${index}.amount`, first);
    setValue(`payments.${index}.percentage`, null);
    insert(
      index + 1,
      { concept: second, amount: sumMoney([amount, -first]), dueOn: "", percentage: null, collected: 0 },
      { shouldFocus: false },
    );
  }

  const termOptions = [
    ...(terms?.length ? terms.map((t) => ({ label: t.name, value: t.id })) : [{ label: "70/30 (general)", value: STANDARD }]),
    ...(isEditing && !chosen ? [{ label: "La de esta cuenta", value: SAVED }] : []),
  ];

  return (
    <>
      {/* Con plata ya cobrada no se ofrece: aplicar otra forma reemplaza todos los cobros. */}
      {!hasCollected && (
        <Field>
          <Label>Forma de cobro</Label>
          <Select
            items={termOptions}
            value={isEditing && !choice ? SAVED : (term?.id ?? STANDARD)}
            onValueChange={(value) => {
              if (!value || value === SAVED) return;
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
              : "Define los campos de abajo. Los cambios valen solo para esta cuenta."}
          </FieldDescription>
        </Field>
      )}

      {!byAmounts && <Field>
        <Label>Valor del flete *</Label>
        <Input
          {...register("freightValue", {
            setValueAs: parseMoney,
            onChange: (e) => {
              freightTyped.current = isNumber(parseMoney(e.target.value));
              recalculate();
            },
          })}
          type="number"
          step="0.01"
          placeholder="15412"
        />
        <FieldDescription>Sin el peaje, que va abajo y se suma.</FieldDescription>
        <FieldError errors={[errors.freightValue]} />
      </Field>}

      {(!byAmounts || getValues("tollId")) && <div className="grid grid-cols-2 gap-3">
        <Field>
          <Label className="truncate">{tollConcept}</Label>
          <Input
            {...register("tollAmount", { setValueAs: parseMoney })}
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
      </div>}

      <section>
        <h3 className="border-b pb-2 font-semibold">Cobros</h3>
        <ul className="divide-y">
          {fields.map((field, index) => {
            const payment = payments[index];
            const rowErrors = errors.payments?.[index];
            const collected = field.collected;
            const isBalance = index === fields.length - 1;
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
                      fields.length >= MAX_PAYMENTS || !((payment?.amount || 0) >= 0.02) || collected >= (payment?.amount || 0)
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
                      touched.current = true;
                      remove(index);
                      recalculate();
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field>
                    <Label htmlFor={`payment-amount-${field.key}`} className="text-xs text-muted-foreground tabular-nums">
                      Monto
                      {!byAmounts && isNumber(freight) && freight > 0 && (payment?.amount ?? 0) > 0 &&
                        ` · ${formatPercentage((payment.amount! / freight) * 100)}`}
                    </Label>
                    <Input
                      id={`payment-amount-${field.key}`}
                      {...register(`payments.${index}.amount`, {
                        setValueAs: parseMoney,
                        onChange: (e) => onAmountTyped(index, parseMoney(e.target.value)),
                      })}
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
                {collected > 0 && <p className="text-xs text-success tabular-nums">Ya entraron {money(collected)}</p>}
                {isBalance && !isAuto && difference !== 0 && (
                  <div role="status" className="text-sm">
                    <p className="font-medium text-warning tabular-nums">
                      Debería ser {money(expectedBalance!)}: hay {money(Math.abs(difference))} de diferencia.
                    </p>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto px-0 py-1"
                      onClick={() => {
                        setIsAuto(true);
                        recalculate(true);
                      }}
                    >
                      Usar el calculado
                    </Button>
                  </div>
                )}
                <FieldError errors={[rowErrors?.concept, rowErrors?.amount, isBalance ? balanceError : undefined]} />
              </li>
            );
          })}
        </ul>
        <div className="border-t pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={fields.length >= MAX_PAYMENTS}
            onClick={() => {
              touched.current = true;
              // Por porcentaje va antes del saldo, que sigue siendo el último.
              insert(byAmounts ? fields.length : fields.length - 1, { concept: "", amount: undefined, dueOn: "", percentage: null, collected: 0 });
            }}
          >
            <Plus className="h-4 w-4" />
            Agregar cobro
          </Button>
        </div>
      </section>

      <section>
        <h3 className="border-b pb-2 font-semibold">Descuentos</h3>
        {discountFields.fields.length > 0 && (
          <ul className="divide-y border-b">
            {discountFields.fields.map((field, index) => (
              <li key={field.key} className="space-y-1 py-3">
                <div className="flex items-center gap-2">
                  <Input
                    {...register(`discounts.${index}.concept`)}
                    aria-label={`Concepto del descuento ${index + 1}`}
                    placeholder="Multa"
                    maxLength={60}
                    className="font-medium"
                  />
                  <Input
                    {...register(`discounts.${index}.amount`, {
                      setValueAs: parseMoney,
                      onChange: () => {
                        touched.current = true;
                        recalculate();
                      },
                    })}
                    type="number"
                    step="0.01"
                    placeholder="0"
                    aria-label={`Monto del descuento ${index + 1}`}
                    className="w-28 shrink-0 tabular-nums"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar el descuento ${index + 1}`}
                    onClick={() => {
                      touched.current = true;
                      discountFields.remove(index);
                      recalculate();
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <FieldError errors={[errors.discounts?.[index]?.concept, errors.discounts?.[index]?.amount]} />
              </li>
            ))}
          </ul>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          disabled={discountFields.fields.length >= MAX_DISCOUNTS}
          onClick={() => {
            touched.current = true;
            discountFields.append({ concept: "", amount: undefined });
          }}
        >
          <Plus className="h-4 w-4" />
          Agregar descuento
        </Button>
      </section>

      {(byAmounts || isNumber(freight)) && (
        <div className="border-t pt-3 text-sm tabular-nums">
          <p className="font-semibold">Total a cobrar {money(sumMoney([freight, toll, -discountTotal]))}</p>
          {byAmounts
            ? discountTotal > 0 && (
                <p className="text-xs text-muted-foreground">
                  Aparte te descontaron {money(discountTotal)}
                </p>
              )
            : (discountTotal > 0 || (toll || 0) > 0) && (
                <p className="text-xs text-muted-foreground">
                  Flete {money(freight!)}
                  {(toll || 0) > 0 && ` + peaje ${money(toll!)}`}
                  {discountTotal > 0 && ` − descuentos ${money(discountTotal)}`}
                </p>
              )}
          {byAmounts && errors.freightValue && (
            <FieldError>{(freight || 0) > 0 ? errors.freightValue.message : "Escribí el monto de al menos un cobro"}</FieldError>
          )}
        </div>
      )}
    </>
  );
}
