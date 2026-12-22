"use client"

import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Field, FieldDescription, FieldError, FieldGroup } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SheetFormActions } from "@/components/sheet-form-actions"
import { assignTrip, openTripOf, truckById } from "@/lib/driver-prototype-store"
import type { ProtoState } from "@/types/driver-prototype"

// Mismos largos que CreateTripDto del back (Origin/Destination 2-500).
const schema = z.object({
  driverId: z.string().min(1, "Elegí el chofer"),
  origin: z.string().trim().min(2, "Mínimo 2 caracteres").max(500, "Máximo 500 caracteres"),
  destination: z.string().trim().min(2, "Mínimo 2 caracteres").max(500, "Máximo 500 caracteres"),
  departureDate: z.string().min(1, "Ingresá la fecha"),
})

type Values = z.infer<typeof schema>

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function AssignTripForm({ state, onDone }: { state: ProtoState; onDone: () => void }) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { driverId: "", origin: "", destination: "", departureDate: today() },
  })
  const driverId = useWatch({ control, name: "driverId" })
  const driverItems = state.drivers.map((d) => {
    const truck = truckById(state, d.truckId)
    const busy = !!openTripOf(state, d.id)
    return {
      value: d.id,
      label: `${d.name} · ${truck?.licensePlate ?? ""}${busy ? " (con viaje)" : ""}`,
      disabled: busy,
    }
  })

  const onSubmit = handleSubmit((values) => {
    try {
      assignTrip(values)
      toast.success("Viaje asignado. El chofer ya lo ve en su app.")
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo asignar")
    }
  })

  return (
    <form onSubmit={onSubmit} className="px-4">
      <FieldGroup className="py-0">
        <Field>
          <Label>Chofer *</Label>
          <Select
            items={driverItems}
            value={driverId || null}
            onValueChange={(v) => setValue("driverId", v ?? "", { shouldValidate: true })}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Elegí el chofer" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {driverItems.map((d) => (
                  <SelectItem key={d.value} value={d.value} disabled={d.disabled}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>El viaje va en el camión asignado al chofer. Un chofer tiene un viaje por vez.</FieldDescription>
          <FieldError errors={[errors.driverId]} />
        </Field>
        <Field>
          <Label>Origen *</Label>
          <Input {...register("origin")} placeholder="Ej: São Paulo" />
          <FieldError errors={[errors.origin]} />
        </Field>
        <Field>
          <Label>Destino *</Label>
          <Input {...register("destination")} placeholder="Ej: Montevideo" />
          <FieldError errors={[errors.destination]} />
        </Field>
        <Field>
          <Label>Fecha de salida *</Label>
          <Input {...register("departureDate")} type="date" />
          <FieldError errors={[errors.departureDate]} />
        </Field>
      </FieldGroup>
      <SheetFormActions submitLabel="Asignar viaje" isSubmitting={isSubmitting} />
    </form>
  )
}
