"use client"

import { Combobox } from "@/components/ui/combobox"

const NONE = "none"

type ClientOption = { id: string; name: string }

// Selector de cliente con buscador: la lista es larga y se busca sin importar tildes ni mayúsculas.
export function ClientSelect({
  clients,
  value,
  onChange,
  savedClient,
  allowNone = false,
}: {
  clients: ClientOption[]
  value: string | null
  onChange: (value: string | null) => void
  /** El que ya estaba guardado: si se dio de baja no viene en la lista y hay que mostrarlo igual. */
  savedClient?: ClientOption
  allowNone?: boolean
}) {
  const all = savedClient && !clients.some((c) => c.id === savedClient.id) ? [savedClient, ...clients] : clients
  const options = [
    ...(allowNone ? [{ label: "Sin cliente", value: NONE }] : []),
    ...all.map((c) => ({ label: c.name, value: c.id })),
  ]

  return (
    <Combobox
      options={options}
      value={value || (allowNone ? NONE : "")}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
      placeholder="Seleccionar cliente"
      searchPlaceholder="Buscar cliente..."
      emptyMessage="No se encontraron clientes."
    />
  )
}
