"use client";
import { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Pencil, ReceiptTextIcon, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { TruckPlateCell } from "@/components/truck-plate";
import { ExpenseDeleteFooter } from "@/components/expense-delete-footer";
import { formatCurrency, formatDate, DisplayCurrency } from "@/lib/format";
import { getDisplayValue } from "@/lib/currency";

export type Expense = {
  id: string;
  date: string;
  createdAt: string | null;
  expenseCategoryId: string | null;
  categoryName: string | null;
  value: number;
  valueUSD: number | null;
  valueBRL: number | null;
  valueUYU: number | null;
  currency: string;
  truckId: string | null;
  truckLicensePlate: string | null;
  name: string | null;
  kilometers: number | null;
  liters: number | null;
  tripId?: string | null;
  maintenanceId?: string | null;
  // Presente cuando el egreso es el salario del chofer generado desde un ingreso.
  incomeId?: string | null;
  // Comprobante del chofer del que salió: permite volver a ver la foto.
  driverSubmissionId?: string | null;
};

export function getColumns(
  onEdit: (expense: Expense) => void,
  onDelete: (expense: Expense, alsoDeleteIncome: boolean) => Promise<void>,
  displayCurrency: DisplayCurrency = "BRL",
  onViewReceipt?: (submissionId: string) => void,
): ColumnDef<Expense>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => {
        const name = row.getValue("name") as string | null;
        if (!name) return <span className="text-muted-foreground">—</span>;
        return name;
      },
    },
    {
      // Ordena por lo que se muestra (convertido a la moneda elegida), no por el valor
      // en su moneda original: mezclar USD, BRL y UYU daba un orden sin sentido.
      id: "value",
      accessorFn: (row) => getDisplayValue(row, displayCurrency),
      header: "Valor",
      cell: ({ row }) => (
        <span className="font-medium tabular-nums text-danger">
          {formatCurrency(getDisplayValue(row.original, displayCurrency), displayCurrency)}
        </span>
      ),
    },
    {
      accessorKey: "categoryName",
      header: "Categoría",
      cell: ({ row }) => {
        const name = row.getValue("categoryName") as string | null;
        return name ? <span className="text-sm">{name}</span> : <span className="text-sm text-muted-foreground">Sin categoría</span>;
      },
    },
    {
      accessorKey: "truckLicensePlate",
      header: "Camión",
      cell: ({ row }) => {
        return <TruckPlateCell truckId={row.original.truckId} plate={row.getValue("truckLicensePlate") as string | null} />;
      },
    },
    {
      accessorKey: "date",
      header: "Fecha",
      sortingFn: (rowA, rowB) => {
        const dateA = rowA.original.date;
        const dateB = rowB.original.date;
        if (dateA !== dateB) return dateA < dateB ? -1 : 1;
        const ca = rowA.original.createdAt ?? "";
        const cb = rowB.original.createdAt ?? "";
        return ca < cb ? -1 : ca > cb ? 1 : 0;
      },
      cell: ({ row }) => {
        const date: string = row.getValue("date");
        return formatDate(date);
      },
    },
    {
      accessorKey: "kilometers",
      header: "Km",
      cell: ({ row }) => {
        const km = row.getValue("kilometers") as number | null;
        if (km == null) return <span className="text-muted-foreground">—</span>;
        return km.toLocaleString("es-UY");
      },
    },
    {
      accessorKey: "liters",
      header: "Litros",
      cell: ({ row }) => {
        const liters = row.getValue("liters") as number | null;
        if (liters == null) return <span className="text-muted-foreground">—</span>;
        return liters.toLocaleString("es-UY");
      },
    },
    {
      id: "actions",
      enableSorting: false,
      cell: ({ row }) => {
        const expense = row.original;
        return (
          <div key={expense.id} className="flex gap-2 justify-end">
            {expense.driverSubmissionId && onViewReceipt && (
              <Button variant="ghost" size="icon" aria-label="Ver comprobante" onClick={() => onViewReceipt(expense.driverSubmissionId!)}>
                <ReceiptTextIcon className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="icon" aria-label="Editar egreso" onClick={() => onEdit(expense)}>
              <Pencil className="h-4 w-4" />
            </Button>

            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <Button variant="ghost" size="icon" aria-label="Eliminar egreso">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                }
              />
              <AlertDialogContent size="sm">
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar egreso?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta acción no se puede deshacer. Se eliminará el egreso{" "}
                    <span className="font-medium text-foreground">
                      {expense.name ?? expense.categoryName ?? "Sin categoría"}
                    </span>{" "}
                    por valor de{" "}
                    <span className="font-medium text-foreground">
                      {formatCurrency(getDisplayValue(expense, displayCurrency), displayCurrency)}
                    </span>{" "}
                    de tu registro.
                    {expense.maintenanceId && " También se eliminará el mantenimiento asociado."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <ExpenseDeleteFooter
                  incomeId={expense.incomeId}
                  onConfirm={(alsoDeleteIncome) => onDelete(expense, alsoDeleteIncome)}
                />
              </AlertDialogContent>
            </AlertDialog>
          </div>
        );
      },
    },
  ];
}
