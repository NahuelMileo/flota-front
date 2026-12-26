"use client";
import { ColumnDef } from "@tanstack/react-table";
import { createContext, useContext, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pencil, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { formatCurrency, formatCurrency2, formatDate, DisplayCurrency } from "@/lib/format";
import { readableTextColor } from "@/lib/color-contrast";
import { sumMoney } from "@/lib/payment-terms";
import { parseMoney, todayIso } from "./receivable-schema";
import {
  RECEIVABLE_STATUS_LABELS,
  type Receivable,
  type ReceivablePayment,
  type ReceivableStatus,
} from "@/types/receivable";

/**
 * La cuenta cuyo cobro está en curso, para deshabilitar sus celdas mientras viaja el
 * pedido. Va por contexto y no por parámetro de `getColumns`: cada llamada a `getColumns`
 * crea funciones `cell` nuevas, y como flexRender las usa como tipo de componente, React
 * desmonta y vuelve a montar cada celda. Con el botón recreado en medio del cobro no hay
 * transición de color ni de altura posible.
 */
export const CollectingReceivableContext = createContext<string | null>(null);

/** Clases de la pastilla según el estado del cobro. */
const PAYMENT_CLASSES: Record<ReceivableStatus, string> = {
  Collected: "bg-green-600 text-white hover:bg-green-700",
  Partial: "bg-warning-surface text-foreground ring-1 ring-inset ring-warning-border",
  Pending: "bg-red-600 text-white hover:bg-red-700",
};

export type CollectInput = { amount: number; dateUtc: string };

type PaymentActions = {
  onCollect: (receivable: Receivable, payment: ReceivablePayment, input: CollectInput) => void;
  onUndoCollect: (receivable: Receivable, payment: ReceivablePayment, incomeId: string) => void;
};

function displayValue(receivable: Receivable, currency: DisplayCurrency): number {
  if (currency === "USD") return receivable.valueUSD ?? receivable.netValue;
  if (currency === "UYU") return receivable.valueUYU ?? receivable.netValue;
  return receivable.valueBRL ?? receivable.netValue;
}

function PaymentPill({
  receivable,
  payment,
  onCollect,
  onUndoCollect,
}: { receivable: Receivable; payment: ReceivablePayment } & PaymentActions) {
  /*
    El diálogo se controla desde acá porque AlertDialogAction es un botón común, no un
    Close, y la pastilla sobrevive al cobro (que es lo que permite animar el color).
  */
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [amountInput, setAmountInput] = useState("");
  const [collectDate, setCollectDate] = useState(todayIso);
  const isBusy = useContext(CollectingReceivableContext) === receivable.id;

  const { concept, status, collections, pendingAmount } = payment;
  const money = (value: number) => formatCurrency2(value, receivable.currency as DisplayCurrency);
  const lastCollection = collections.at(-1);
  const fieldId = `collect-${payment.id}`;

  const amount = parseMoney(amountInput);
  const isValid = amount !== undefined && amount > 0 && amount <= pendingAmount && !!collectDate;
  const left = isValid ? sumMoney([pendingAmount, -amount]) : 0;

  function openDialog(open: boolean) {
    if (open) {
      setAmountInput(String(pendingAmount));
      setCollectDate(todayIso());
    }
    setIsDialogOpen(open);
  }

  function undo(incomeId: string) {
    setIsDialogOpen(false);
    onUndoCollect(receivable, payment, incomeId);
  }

  /*
    Un solo botón para todos los estados: si cada uno montara el suyo, el rojo→verde no
    tendría desde dónde transicionar. Mientras viaja el pedido queda deshabilitado pero no
    se apaga: un opacity sobre el color pleno se lee como un flash.
  */
  return (
    <AlertDialog open={isDialogOpen} onOpenChange={openDialog}>
      <AlertDialogTrigger
        render={
          <button
            type="button"
            disabled={isBusy}
            aria-label={
              status === "Collected"
                ? `${concept}, ${money(payment.amount)} cobrado. Deshacer cobro`
                : `Cobrar ${concept}, faltan ${money(pendingAmount)}`
            }
            className={`min-w-28 cursor-pointer rounded-md px-2.5 py-1.5 text-left font-semibold whitespace-nowrap tabular-nums transition-[background-color,color,transform] duration-(--dur-base) ease-emphasis active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-wait ${PAYMENT_CLASSES[status]}`}
          >
            <span className="block max-w-40 truncate text-xs font-normal">{concept}</span>
            {money(payment.amount)}
            {/* La fecha se desliza: crece la altura real y la fila acompaña. `initial={false}`
                para que al cargar la grilla no se abran todas de una. */}
            <AnimatePresence initial={false}>
              {status === "Collected" && lastCollection && (
                <motion.span
                  key="collected-at"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 0.9 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                  className="block overflow-hidden text-xs font-normal"
                >
                  {formatDate(lastCollection.dateUtc)}
                </motion.span>
              )}
            </AnimatePresence>
            {status === "Partial" && (
              <span className="block text-xs font-normal">Faltan {money(pendingAmount)}</span>
            )}
            {status !== "Collected" && payment.dueOn && (
              <span className="block text-xs font-normal">
                {payment.isOverdue ? "Atrasado, era el" : "Para el"} {formatDate(payment.dueOn)}
              </span>
            )}
          </button>
        }
      />
      <AlertDialogContent size="sm">
        {status === "Collected" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {collections.length === 1 ? "¿Deshacer el cobro?" : `Cobros de ${concept}`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {collections.length === 1 ? (
                  <>
                    Se eliminará el ingreso de{" "}
                    <span className="font-medium text-foreground">{money(collections[0].amount)}</span> de{" "}
                    {receivable.clientName}, y {concept} volverá a figurar como pendiente.
                  </>
                ) : (
                  "Al deshacer uno se elimina su ingreso y esa parte vuelve a quedar pendiente."
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {collections.length > 1 && <CollectionList payment={payment} money={money} onUndo={undo} />}
            <AlertDialogFooter className={collections.length > 1 ? "grid-cols-1!" : undefined}>
              <AlertDialogCancel>{collections.length === 1 ? "Cancelar" : "Cerrar"}</AlertDialogCancel>
              {collections.length === 1 && (
                <AlertDialogAction variant="destructive" onClick={() => undo(collections[0].incomeId)}>
                  Deshacer cobro
                </AlertDialogAction>
              )}
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Cobrar {concept}</AlertDialogTitle>
              <AlertDialogDescription>
                Se registrará un ingreso de {receivable.clientName} ({receivable.truckLicensePlate}).
              </AlertDialogDescription>
            </AlertDialogHeader>
            {collections.length > 0 && <CollectionList payment={payment} money={money} onUndo={undo} />}
            {/* Monto y fecha reales: lo que entró puede ser menos de lo pactado, y suele
                cargarse unos días después. */}
            <div className="space-y-3">
              <div>
                <Label htmlFor={`${fieldId}-amount`}>Monto que entró</Label>
                <Input
                  id={`${fieldId}-amount`}
                  type="number"
                  step="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  aria-describedby={`${fieldId}-hint`}
                  className="mt-1"
                />
                <p id={`${fieldId}-hint`} className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {amount !== undefined && amount > pendingAmount
                    ? `Es más de lo pendiente (${money(pendingAmount)}). Si se pactó más, editá la cuenta.`
                    : left > 0
                      ? `Quedan ${money(left)} pendientes.`
                      : `Pendiente: ${money(pendingAmount)}`}
                </p>
              </div>
              <div>
                <Label htmlFor={`${fieldId}-date`}>Fecha de cobro</Label>
                <Input
                  id={`${fieldId}-date`}
                  type="date"
                  value={collectDate}
                  onChange={(e) => setCollectDate(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={!isValid}
                onClick={() => {
                  if (!isValid) return;
                  setIsDialogOpen(false);
                  onCollect(receivable, payment, { amount, dateUtc: collectDate });
                }}
              >
                Cobrar
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function CollectionList({
  payment,
  money,
  onUndo,
}: {
  payment: ReceivablePayment;
  money: (value: number) => string;
  onUndo: (incomeId: string) => void;
}) {
  return (
    <ul className="divide-y border-y text-sm">
      {payment.collections.map((c) => (
        <li key={c.incomeId} className="flex items-center justify-between gap-2 py-1.5 tabular-nums">
          <span>
            <span className="font-medium">{money(c.amount)}</span>{" "}
            <span className="text-muted-foreground">el {formatDate(c.dateUtc)}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Deshacer el cobro de ${money(c.amount)}`}
            className="text-destructive"
            onClick={() => onUndo(c.incomeId)}
          >
            Deshacer
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function getColumns(
  onEdit: (receivable: Receivable) => void,
  onDelete: (receivable: Receivable) => void,
  { onCollect, onUndoCollect }: PaymentActions,
  displayCurrency: DisplayCurrency = "BRL",
): ColumnDef<Receivable>[] {
  return [
    {
      accessorKey: "dateUtc",
      header: "Fecha",
      cell: ({ row }) => <span className="tabular-nums">{formatDate(row.getValue("dateUtc"))}</span>,
    },
    {
      accessorKey: "truckLicensePlate",
      header: "Camión",
      cell: ({ row }) => {
        const { truckLicensePlate, truckColor } = row.original;
        if (!truckColor) return <span className="font-medium">{truckLicensePlate}</span>;
        return (
          <span
            className="inline-block rounded-md px-2.5 py-1 font-mono text-[0.8125rem] font-medium tracking-tight"
            style={{ backgroundColor: truckColor, color: readableTextColor(truckColor) }}
          >
            {truckLicensePlate}
          </span>
        );
      },
    },
    {
      accessorKey: "clientName",
      header: "Cliente",
    },
    {
      id: "payments",
      header: "Cobros",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1.5 md:min-w-60">
          {row.original.payments.map((payment) => (
            <PaymentPill
              key={payment.id}
              receivable={row.original}
              payment={payment}
              onCollect={onCollect}
              onUndoCollect={onUndoCollect}
            />
          ))}
          {/* No es un botón ni lleva color de estado: un descuento no se cobra. */}
          {row.original.discounts.map((discount, i) => (
            <div
              key={i}
              className="min-w-28 rounded-md border border-dashed px-2.5 py-1.5 font-semibold whitespace-nowrap text-muted-foreground tabular-nums"
            >
              <span className="block max-w-40 truncate text-xs font-normal">Descuento: {discount.concept}</span>
              −{formatCurrency2(discount.amount, row.original.currency as DisplayCurrency)}
            </div>
          ))}
        </div>
      ),
    },
    {
      accessorKey: "netValue",
      header: "Total",
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatCurrency(displayValue(row.original, displayCurrency), displayCurrency)}
        </span>
      ),
    },
    {
      accessorKey: "notes",
      header: "Ruta",
      cell: ({ row }) =>
        row.original.notes ?? <span className="text-muted-foreground">—</span>,
    },
    {
      accessorKey: "status",
      header: "Estado",
      cell: ({ row }) => RECEIVABLE_STATUS_LABELS[row.original.status],
    },
    {
      id: "actions",
      enableSorting: false,
      cell: ({ row }) => {
        const receivable = row.original;
        const collectionCount = receivable.payments.reduce((n, p) => n + p.collections.length, 0);
        return (
          <div key={receivable.id} className="flex gap-2 justify-end">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Editar cuenta a recibir"
              onClick={() => onEdit(receivable)}
            >
              <Pencil className="h-4 w-4" />
            </Button>

            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <Button variant="ghost" size="icon" aria-label="Eliminar cuenta a recibir">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                }
              />
              <AlertDialogContent size="sm">
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar la cuenta a recibir?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta acción no se puede deshacer. Se eliminará la cuenta de{" "}
                    <span className="font-medium text-foreground">{receivable.clientName}</span> del{" "}
                    {formatDate(receivable.dateUtc)} por{" "}
                    <span className="font-medium text-foreground">
                      {formatCurrency2(receivable.netValue, receivable.currency as DisplayCurrency)}
                    </span>
                    .
                    {collectionCount > 0 && (
                      <>
                        {" "}
                        Tiene{" "}
                        <span className="font-medium text-foreground">
                          {collectionCount}{" "}
                          {collectionCount === 1 ? "cobro registrado" : "cobros registrados"}
                        </span>{" "}
                        por{" "}
                        <span className="font-medium text-foreground">
                          {formatCurrency2(
                            receivable.collectedAmount,
                            receivable.currency as DisplayCurrency,
                          )}
                        </span>
                        : esos ingresos también se eliminan.
                      </>
                    )}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => onDelete(receivable)}>
                    Eliminar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        );
      },
    },
  ];
}
