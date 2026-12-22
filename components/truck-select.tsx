"use client"

import { SelectContent, SelectGroup, SelectItem } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { Truck } from "@/types/truck"

/*
  Lista de un selector de camión. El campo suele ir a media fila (al lado de la fecha), y
  "IWV9C44 - Iveco Stralis Hi-Way 480" en una sola línea no entraba: se cortaba o la lista
  se salía del diálogo. Acá la lista toma el ancho del campo, se abre debajo de él y cada
  camión muestra el punto de su color, la matrícula y el modelo abajo, que baja de línea
  si es largo en vez de cortarse.

  `items` es el mismo arreglo que recibe <Select items>: lo que no es un camión
  ("Empresa", un camión dado de baja) se muestra con su label.
*/
export function TruckSelectContent({
  items,
  trucks,
}: {
  items: { value: string; label: string }[]
  trucks: Truck[] | null | undefined
}) {
  const byId = new Map((trucks ?? []).map((t) => [t.id, t]))
  return (
    <SelectContent alignItemWithTrigger={false}>
      <SelectGroup>
        {items.map((item) => {
          const truck = byId.get(item.value)
          return (
            <SelectItem key={item.value} value={item.value}>
              <span className="flex min-w-0 items-start gap-2 whitespace-normal">
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    truck && !truck.color && "border border-muted-foreground/40",
                  )}
                  style={truck?.color ? { backgroundColor: truck.color } : undefined}
                />
                <span className="flex min-w-0 flex-col">
                  <span className={cn(truck && "font-medium")}>{truck ? truck.licensePlate : item.label}</span>
                  {truck?.model && <span className="text-xs break-words text-muted-foreground">{truck.model}</span>}
                </span>
              </span>
            </SelectItem>
          )
        })}
      </SelectGroup>
    </SelectContent>
  )
}
