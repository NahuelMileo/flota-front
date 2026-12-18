"use client";

import { Button } from "@/components/ui/button";
import { Tag, TruckIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable, DataTableSkeleton } from "@/components/data-table";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import { fetchWithAuth } from "@/lib/api";
import { deleteExpense } from "@/lib/driver-salary";
import { useTrucks } from "@/hooks/use-trucks";
import { TruckColorsProvider } from "@/components/truck-plate";
import type { ExpenseCategory } from "@/types/expense-category";
import { getColumns, Expense } from "./columns";
import { TotalLine } from "@/components/total-line";
import { ExpenseBreakdownChart } from "@/components/expense-breakdown-chart";
import { useDateFilter } from "@/context/date-filter-context";
import { isInSelectedMonth } from "@/lib/month-filter";
import { useCurrency } from "@/context/currency-context";
import AddExpenseForm from "./AddExpenseForm";
import EditExpenseForm from "./EditExpenseForm";
import { FilterSelect } from "@/components/filter-select";
import { PendingReceipts } from "@/components/driver/receipt-queue";
import { ReceiptDialog } from "@/components/driver/receipt-dialog";
import { useRetained } from "@/hooks/use-retained";


export default function ExpensePage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [prevMonthExpenses, setPrevMonthExpenses] = useState<Expense[]>([]);
  const trucks = useTrucks();
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const shownExpense = useRetained(editingExpense);
  const [receiptId, setReceiptId] = useState<string | null>(null);

  const [selectedTruckId, setSelectedTruckId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const { selectedDate } = useDateFilter();
  const { displayCurrency, getDisplayValue } = useCurrency();

  const fetchCategories = async () => {
    try {
      const res = await fetchWithAuth(
        `/api/expense-categories`,
        { method: "GET" }
      );
      if (!res.ok) throw new Error();
      const data = await res.json();
      setCategories(data);
    } catch {
      toast.error("Error al cargar categorías");
    }
  };

  const buildMonthQuery = (date: Date | null) => {
    if (!date) return "";
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    return `?month=${month}&year=${year}`;
  };

  const fetchExpenses = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchWithAuth(
        `/api/expenses${buildMonthQuery(selectedDate)}`,
        { method: "GET" }
      );
      if (!res.ok) throw new Error();
      const data = await res.json();
      setExpenses(data);
    } catch {
      toast.error("Error al cargar egresos");
    } finally {
      setIsLoading(false);
    }
  }, [selectedDate]);

  const fetchPrevMonthExpenses = useCallback(async () => {
    if (!selectedDate) {
      setPrevMonthExpenses([]);
      return;
    }
    const prevMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1);
    try {
      const res = await fetchWithAuth(
        `/api/expenses${buildMonthQuery(prevMonth)}`,
        { method: "GET" }
      );
      if (!res.ok) throw new Error();
      setPrevMonthExpenses(await res.json());
    } catch {
      setPrevMonthExpenses([]);
    }
  }, [selectedDate]);

  // ================= FETCH =================
  useEffect(() => {
    fetchExpenses();
    fetchPrevMonthExpenses();
  }, [fetchExpenses, fetchPrevMonthExpenses]);

  useEffect(() => {
    fetchCategories();
  }, []);

  // ================= DERIVADOS =================
  const selectedTruck = useMemo(
    () => trucks.find((t) => t.id === selectedTruckId) ?? null,
    [trucks, selectedTruckId]
  );

  const matchesTruckFilter = useCallback(
    (expense: Expense) => {
      if (!selectedTruckId) return true;
      if (selectedTruckId === "none") return !expense.truckId && !expense.truckLicensePlate;
      if (expense.truckId === selectedTruckId) return true;
      if (!expense.truckId && selectedTruck && expense.truckLicensePlate === selectedTruck.licensePlate) return true;
      return false;
    },
    [selectedTruckId, selectedTruck]
  );

  const matchesCategoryFilter = useCallback(
    (expense: Expense) => {
      if (selectedCategoryId === null) return true;
      if (selectedCategoryId === "none") return !expense.expenseCategoryId;
      return expense.expenseCategoryId === selectedCategoryId;
    },
    [selectedCategoryId]
  );

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((expense) => matchesTruckFilter(expense) && matchesCategoryFilter(expense))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date > a.date ? 1 : -1;
        return (b.createdAt ?? "") > (a.createdAt ?? "") ? 1 : -1;
      });
  }, [expenses, matchesTruckFilter, matchesCategoryFilter]);

  const total = useMemo(
    () => filteredExpenses.reduce((acc, e) => acc + getDisplayValue(e), 0),
    [filteredExpenses, getDisplayValue]
  );

  const previousMonthTotal = useMemo(() => {
    return prevMonthExpenses
      .filter((expense) => matchesTruckFilter(expense) && matchesCategoryFilter(expense))
      .reduce((acc, e) => acc + getDisplayValue(e), 0);
  }, [prevMonthExpenses, matchesTruckFilter, matchesCategoryFilter, getDisplayValue]);

  const variation = useMemo(() => {
    if (previousMonthTotal === 0) return undefined;
    return Math.round(((total - previousMonthTotal) / previousMonthTotal) * 100);
  }, [total, previousMonthTotal]);

  // ================= CRUD =================
  const appendExpenses = (newExpenses: Expense[]) => {
    const visible = newExpenses.filter((e) => isInSelectedMonth(e.date, selectedDate));
    setExpenses((prev) => [...prev, ...visible]);
  };

  const handleAddExpense = (newExpenses: Expense[]) => {
    appendExpenses(newExpenses);
    setIsAddDialogOpen(false);
  };

  const handleUpdateExpense = (updated: Expense) => {
    const scrollY = window.scrollY
    // Si la edición lo movió a otro mes, deja de pertenecer a esta lista.
    setExpenses((prev) =>
      isInSelectedMonth(updated.date, selectedDate)
        ? prev.map((e) => (e.id === updated.id ? updated : e))
        : prev.filter((e) => e.id !== updated.id)
    )
    setEditingExpense(null)
    requestAnimationFrame(() => window.scrollTo(0, scrollY))
  };

  const handleDeleteExpense = useCallback(async (expense: Expense, alsoDeleteIncome: boolean) => {
    try {
      await deleteExpense(expense, alsoDeleteIncome);

      setExpenses((prev) => prev.filter((e) => e.id !== expense.id));
      toast.success(alsoDeleteIncome && expense.incomeId ? "Egreso e ingreso eliminados" : "Egreso eliminado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al eliminar egreso");
    }
  }, []);

  const columns = useMemo(
    () =>
      getColumns(
        (expense) => setEditingExpense(expense),
        handleDeleteExpense,
        displayCurrency,
        setReceiptId
      ),
    [handleDeleteExpense, displayCurrency]
  );

  // ================= FILTER OPTIONS =================
  // ================= UI =================
  return (
    // pb-20 en el celular: deja lugar al botón fijo de "Agregar egreso", que va encima de la
    // barra de navegación (el layout ya reserva el alto de la barra).
    <div className="p-4 pb-20 md:p-6 flex flex-col gap-4">
      <PendingReceipts trucks={trucks} categories={categories} onCreated={appendExpenses} />
      <ReceiptDialog submissionId={receiptId} onClose={() => setReceiptId(null)} />

      {/* FILTERS */}
      <div className="flex flex-wrap items-center gap-1">
        <FilterSelect
          label="Camión"
          icon={TruckIcon}
          value={selectedTruckId}
          onChange={setSelectedTruckId}
          options={trucks.map((t) => ({ label: t.licensePlate, value: t.id }))}
          allLabel="Todos"
        />
        <FilterSelect
          label="Categoría"
          icon={Tag}
          value={selectedCategoryId}
          onChange={setSelectedCategoryId}
          options={[
            { label: "Sin categoría", value: "none" },
            ...categories.map((c) => ({ label: c.name, value: c.id })),
          ]}
          allLabel="Todas"
          searchable
        />
        <Sheet open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          {/* Cargar un egreso es lo que más se hace desde el celular: ahí el botón queda fijo
              abajo, al alcance del pulgar, en vez de solo en un renglón entre los filtros. */}
          <SheetTrigger
            render={
              <Button className="fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 h-11 shadow-lg md:static md:ml-auto md:h-8 md:shadow-none">
                Agregar egreso
              </Button>
            }
          />

          <SheetContent className="overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Agregar egreso</SheetTitle>
              <SheetDescription>Registrá un nuevo egreso.</SheetDescription>
            </SheetHeader>

            <div className="px-4 pb-6">
              <AddExpenseForm
                onInstallmentsCreated={() => {
                  setIsAddDialogOpen(false);
                  fetchExpenses();
                }}
                trucks={trucks}
                categories={categories}
                onSuccess={handleAddExpense}
              />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* TOTAL */}
      <div className="grid grid-cols-1 gap-4">
        <TotalLine
          total={total}
          count={filteredExpenses.length}
          noun={["egreso", "egresos"]}
          variation={variation}
          higherIsBetter={false}
          tone="negative"
        />
      </div>

      {/* CHART */}
      <ExpenseBreakdownChart expenses={filteredExpenses} displayCurrency={displayCurrency} />

      {/* EDIT SHEET */}
      <Sheet
        open={!!editingExpense}
        onOpenChange={(open) => {
          if (!open) setEditingExpense(null);
        }}
      >
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Editar egreso</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            {shownExpense && (
              <EditExpenseForm
                expense={shownExpense}
                trucks={trucks}
                categories={categories}
                onSuccess={handleUpdateExpense}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      {isLoading ? (
        <DataTableSkeleton columns={7} showToolbarAction />
      ) : (
        <TruckColorsProvider trucks={trucks}>
          <DataTable
            columns={columns}
            data={filteredExpenses}
            emptyMessage="No hay egresos para el período seleccionado."
            searchPlaceholder="Buscar egreso..."
            csvFilename="egresos"
            csvHeaders={[
              { key: "name", label: "Nombre" },
              { key: "categoryName", label: "Tipo" },
              { key: "value", label: "Valor" },
              { key: "truckLicensePlate", label: "Camión" },
              { key: "date", label: "Fecha" },
              { key: "kilometers", label: "Km" },
              { key: "liters", label: "Litros" },
            ]}
          />
        </TruckColorsProvider>
      )}
    </div>
  );
}
