"use client";

import { Combobox } from "@/components/ui/combobox";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClients } from "@/hooks/use-clients";

const NO_CLIENT = "none";

/*
  Cliente (de la entidad Clientes) y detalle libre de un ingreso. Hace falta uno de los dos:
  "BBM" + "Carga de soja", solo "BBM", o solo "Venta de chatarra".
*/
export function IncomeClientFields({
  clientId,
  onClientChange,
  savedClient,
  lockedClientName,
  description,
  onDescriptionChange,
  error,
}: {
  clientId: string | null;
  onClientChange: (clientId: string | null) => void;
  /** El que ya tenía el ingreso: si se dio de baja no viene en la lista y hay que mostrarlo igual. */
  savedClient?: { id: string; name: string };
  /** Cobro de una cuenta a recibir: el cliente es el de la cuenta y no se cambia acá. */
  lockedClientName?: string;
  description: string;
  onDescriptionChange: (description: string) => void;
  error?: string;
}) {
  const clients = useClients();
  const options = [
    { label: "Sin cliente", value: NO_CLIENT },
    ...(savedClient && !clients.some((c) => c.id === savedClient.id) ? [savedClient] : [])
      .concat(clients)
      .map((c) => ({ label: c.name, value: c.id })),
  ];

  return (
    <>
      <Field>
        <Label>Cliente</Label>
        {lockedClientName ? (
          <Input disabled value={lockedClientName} className="bg-muted cursor-not-allowed" />
        ) : (
          <Combobox
            options={options}
            value={clientId ?? NO_CLIENT}
            onValueChange={(value) => onClientChange(value === NO_CLIENT ? null : value)}
            placeholder="Seleccionar cliente"
            searchPlaceholder="Buscar cliente..."
          />
        )}
      </Field>

      <Field>
        <Label>Detalle</Label>
        <Input
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder="Ej. Carga de soja"
        />
        <FieldDescription>Opcional si elegís un cliente.</FieldDescription>
        <FieldError errors={error ? [{ message: error }] : []} />
      </Field>
    </>
  );
}
