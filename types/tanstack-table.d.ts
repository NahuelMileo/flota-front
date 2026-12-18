import "@tanstack/react-table"
import type { RowData } from "@tanstack/react-table"

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /**
     * Rol de la columna en la vista de lista del celular (`DataTable` debajo de 768px):
     * - `primary`: el renglón principal de la fila. Por defecto, la primera columna.
     * - `amount`: la cifra que va a la derecha. Por defecto, la columna con id `value`.
     * - `hidden`: no se muestra en el celular.
     * El resto va en el renglón secundario como "Encabezado valor".
     */
    mobile?: "primary" | "amount" | "hidden"
  }
}
