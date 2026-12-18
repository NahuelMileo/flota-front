"use client"

import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MONTHS_OPTIONS } from "@/lib/costs"

export type MonthYear = { month: number; year: number }

/** Mes y año en dos campos. No usa `<input type="month">`: Safari y Firefox de escritorio no lo tienen. */
export function MonthYearFields({
  value,
  onChange,
  label,
}: {
  value: MonthYear
  onChange: (value: MonthYear) => void
  label: string
}) {
  return (
    <div className="flex gap-2">
      <Select
        items={MONTHS_OPTIONS}
        value={String(value.month)}
        onValueChange={(v) => v && onChange({ ...value, month: Number(v) })}
      >
        <SelectTrigger className="flex-1" aria-label={`${label}: mes`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {MONTHS_OPTIONS.map((m) => (
              <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Input
        aria-label={`${label}: año`}
        className="flex-1"
        type="number"
        inputMode="numeric"
        value={value.year || ""}
        onChange={(e) => onChange({ ...value, year: Number(e.target.value) })}
      />
    </div>
  )
}
