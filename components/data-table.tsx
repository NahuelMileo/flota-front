"use client"

import {
  Cell,
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from "@tanstack/react-table"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ChevronUp, ChevronDown, ChevronsUpDown, Download, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useIsMobile } from "@/hooks/use-mobile"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

/** Una fila que puede salir de la tabla sin desaparecer de golpe. */
const AnimatedTableRow = motion.create(TableRow)

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[]
  data: TData[]
  emptyMessage?: string
  searchPlaceholder?: string
  csvFilename?: string
  /** `format` traduce valores que la API manda en crudo, como los nombres de un enum. */
  csvHeaders?: { key: keyof TData; label: string; format?: (row: TData) => string }[]
  /** Orden inicial de la tabla, para listados que tienen un orden natural (una fecha). */
  initialSorting?: SortingState
  toolbarAction?: ReactNode
  /**
   * Para listados que pagina y filtra la API (no el navegador): la tabla muestra las
   * filas tal cual las recibe y delega el cambio de página y la búsqueda.
   */
  serverSide?: {
    page: number
    pageCount: number
    onPageChange: (page: number) => void
    search: string
    onSearchChange: (search: string) => void
  }
}

interface DataTableSkeletonProps {
  columns?: number
  rows?: number
  showToolbarAction?: boolean
}

export function DataTableSkeleton({
  columns = 5,
  rows = 6,
  showToolbarAction = false,
}: DataTableSkeletonProps) {
  return (
    <div className="flex flex-col gap-3" aria-label="Cargando tabla" aria-busy="true">
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-full max-w-xs" />
        {showToolbarAction && <Skeleton className="ml-auto h-8 w-28" />}
      </div>
      <div className="overflow-x-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              {Array.from({ length: columns }).map((_, index) => (
                <TableHead key={index}>
                  <Skeleton className="h-3.5 w-16 max-w-full" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: rows }).map((_, rowIndex) => (
              <TableRow key={rowIndex}>
                {Array.from({ length: columns }).map((_, columnIndex) => (
                  <TableCell key={columnIndex}>
                    <Skeleton
                      className={columnIndex === 0 ? "h-4 w-28 max-w-full" : "h-4 w-20 max-w-full"}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export function DataTable<TData, TValue>({
  columns,
  data,
  emptyMessage = "Sin resultados.",
  searchPlaceholder = "Buscar...",
  csvFilename = "export",
  csvHeaders,
  serverSide,
  initialSorting,
  toolbarAction,
}: DataTableProps<TData, TValue>) {
  const isMobile = useIsMobile()
  const [sorting, setSorting] = useState<SortingState>(initialSorting ?? [])
  const [searchInput, setSearchInput] = useState("")
  const [globalFilter, setGlobalFilter] = useState("")

  /*
    Casi todos los listados son entidades con `id`. Cuando lo tienen, la fila se
    identifica por ese id y no por su posición: es lo que permite que una fila borrada
    se desvanezca en su lugar y que una recién creada se pueda señalar. Si el listado no
    trae ids (algún resumen armado en el cliente), todo esto se apaga solo.
  */
  const hasRowIds = data.length > 0 && (data[0] as { id?: unknown })?.id != null
  const rowId = (row: TData) => String((row as { id: unknown }).id)

  // Filas que acaban de aparecer, para destacarlas un instante. Después de dar de alta
  // algo, el usuario no tiene por qué buscar dónde quedó en la tabla.
  const [freshRows, setFreshRows] = useState<Set<string>>(() => new Set())
  const seenRowsRef = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!hasRowIds) return
    const ids = new Set(data.map((row) => rowId(row)))
    const seen = seenRowsRef.current
    seenRowsRef.current = ids

    // Primera carga: no hay nada "nuevo" que señalar, es la tabla apareciendo.
    if (seen === null) return

    // Sólo cuenta como alta si la tabla creció y no se fue ninguna fila. Un cambio de
    // página o de filtro también trae ids que no estaban, y ahí no hay nada que avisar.
    const grew = ids.size > seen.size && [...seen].every((id) => ids.has(id))
    if (!grew) return

    const added = [...ids].filter((id) => !seen.has(id))
    if (added.length > 5) return

    setFreshRows(new Set(added))
    const timer = setTimeout(() => setFreshRows(new Set()), 1600)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, hasRowIds])

  useEffect(() => {
    if (serverSide) return
    const timer = setTimeout(() => setGlobalFilter(searchInput), 300)
    return () => clearTimeout(timer)
  }, [searchInput, serverSide])

  const table = useReactTable({
    data,
    columns,
    ...(hasRowIds ? { getRowId: rowId } : {}),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(serverSide
      ? { manualPagination: true, manualFiltering: true }
      : {
          getFilteredRowModel: getFilteredRowModel(),
          getPaginationRowModel: getPaginationRowModel(),
        }),
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    state: { sorting, globalFilter },
    initialState: { pagination: { pageSize: 10 } },
    autoResetPageIndex: false,
  })

  // Con autoResetPageIndex: false, un filtro puede dejar el pageIndex fuera de rango
  const pageCount = serverSide ? serverSide.pageCount : table.getPageCount()
  const pageIndex = table.getState().pagination.pageIndex
  useEffect(() => {
    if (serverSide) return
    if (pageCount > 0 && pageIndex >= pageCount) table.setPageIndex(pageCount - 1)
  }, [pageCount, pageIndex, table, serverSide])

  const currentPage = serverSide ? serverSide.page : pageIndex + 1
  const canPreviousPage = serverSide ? serverSide.page > 1 : table.getCanPreviousPage()
  const canNextPage = serverSide ? serverSide.page < serverSide.pageCount : table.getCanNextPage()

  function goToPreviousPage() {
    if (serverSide) serverSide.onPageChange(Math.max(1, serverSide.page - 1))
    else changePage(() => table.previousPage())
  }

  function goToNextPage() {
    if (serverSide) serverSide.onPageChange(Math.min(serverSide.pageCount, serverSide.page + 1))
    else changePage(() => table.nextPage())
  }

  function changePage(fn: () => void) {
    const y = window.scrollY
    fn()
    requestAnimationFrame(() => window.scrollTo(0, y))
  }

  function exportCSV() {
    const filteredRows = table.getFilteredRowModel().rows
    const headers = csvHeaders ?? []
    const csvLines = [
      headers.map((h) => h.label).join(","),
      ...filteredRows.map((row) =>
        headers
          .map((h) => {
            const val = h.format ? h.format(row.original) : (row.original as Record<string, unknown>)[h.key as string]
            const str = val == null ? "" : String(val)
            return str.includes(",") ? `"${str}"` : str
          })
          .join(",")
      ),
    ]
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${csvFilename}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fv-rise flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:max-w-xs sm:flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            placeholder={searchPlaceholder}
            value={serverSide ? serverSide.search : searchInput}
            onChange={(e) =>
              serverSide ? serverSide.onSearchChange(e.target.value) : setSearchInput(e.target.value)
            }
            className="border-transparent bg-muted/50 pl-8 hover:bg-muted focus-visible:bg-transparent"
          />
        </div>
        {(csvHeaders || toolbarAction) && (
          <div className="ml-auto flex items-center gap-2">
            {csvHeaders && (
              <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5">
                <Download className="h-4 w-4" />
                Exportar CSV
              </Button>
            )}
            {toolbarAction}
          </div>
        )}
      </div>
      {isMobile ? (
        <MobileRowList
          rows={table.getRowModel().rows.map((row) => ({
            id: row.id,
            cells: row.getVisibleCells(),
            fresh: freshRows.has(row.id),
          }))}
          emptyMessage={emptyMessage}
        />
      ) : (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort()
                  const sorted = header.column.getIsSorted()
                  return (
                    <TableHead
                      key={header.id}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      className={
                        canSort
                          ? "group cursor-pointer select-none transition-colors hover:text-foreground"
                          : ""
                      }
                    >
                      {header.isPlaceholder ? null : (
                        <div className="flex items-center gap-1">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {canSort && (
                            sorted === "asc" ? (
                              <ChevronUp className="h-3 w-3 text-muted-foreground" />
                            ) : sorted === "desc" ? (
                              <ChevronDown className="h-3 w-3 text-muted-foreground" />
                            ) : (
                              <ChevronsUpDown className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-50" />
                            )
                          )}
                        </div>
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              <AnimatePresence initial={false}>
                {table.getRowModel().rows.map((row) => (
                  <AnimatedTableRow
                    key={row.id}
                    data-state={row.getIsSelected() && "selected"}
                    className={freshRows.has(row.id) ? "fv-flash" : undefined}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </AnimatedTableRow>
                ))}
              </AnimatePresence>
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      )}
      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span className="tabular-nums">
            Página {currentPage} de {pageCount}
          </span>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={goToPreviousPage} disabled={!canPreviousPage}>
              Anterior
            </Button>
            <Button variant="ghost" size="sm" onClick={goToNextPage} disabled={!canNextPage}>
              Siguiente
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/*
  En el celular una tabla de 6-8 columnas no entra: se cortaba a la derecha y había que
  deslizarla de costado sin ver los encabezados. Debajo de 768px cada fila pasa a ser un
  ítem de lista: el dato principal arriba, la cifra a la derecha, las acciones al final y
  el resto en un renglón chico "Encabezado valor". El rol de cada columna se puede fijar
  con `meta.mobile` (ver types/tanstack-table.d.ts); sin eso se deduce del id.
*/
type MobileRow<TData> = { id: string; cells: Cell<TData, unknown>[]; fresh: boolean }

function isEmptyValue(cell: Cell<unknown, unknown>) {
  // Las columnas con accessor permiten saber si el dato falta y ahorrarse un "Km —".
  if (!("accessorFn" in cell.column.columnDef) && !("accessorKey" in cell.column.columnDef)) return false
  const value = cell.getValue()
  return value == null || value === ""
}

function MobileRowList<TData>({ rows, emptyMessage }: { rows: MobileRow<TData>[]; emptyMessage: string }) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
  }

  return (
    <ul className="divide-y border-y">
      {rows.map(({ id, cells, fresh }) => {
        const role = (cell: Cell<TData, unknown>) => cell.column.columnDef.meta?.mobile
        const visible = cells.filter((c) => role(c) !== "hidden")
        const actions = visible.find((c) => c.column.id === "actions")
        const data = visible.filter((c) => c !== actions)
        const primary = data.find((c) => role(c) === "primary") ?? data.find((c) => role(c) !== "amount" && c.column.id !== "value")
        const amount = data.find((c) => role(c) === "amount") ?? data.find((c) => c.column.id === "value" && role(c) === undefined)
        const rest = data.filter((c) => c !== primary && c !== amount && !isEmptyValue(c as Cell<unknown, unknown>))

        return (
          <li key={id} className={`flex items-start gap-3 py-3 ${fresh ? "fv-flash" : ""}`}>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0 text-sm font-medium break-words">
                  {primary && flexRender(primary.column.columnDef.cell, primary.getContext())}
                </div>
                {amount && (
                  <div className="shrink-0 text-sm font-medium tabular-nums">
                    {flexRender(amount.column.columnDef.cell, amount.getContext())}
                  </div>
                )}
              </div>
              {rest.length > 0 && (
                <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  {rest.map((cell) => {
                    const header = cell.column.columnDef.header
                    return (
                      <div key={cell.id} className="flex min-w-0 items-center gap-1">
                        {typeof header === "string" && header && (
                          <dt className="text-muted-foreground">{header}</dt>
                        )}
                        <dd className="min-w-0 tabular-nums">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </dd>
                      </div>
                    )
                  })}
                </dl>
              )}
            </div>
            {actions && (
              <div className="-my-1 shrink-0">
                {flexRender(actions.column.columnDef.cell, actions.getContext())}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
