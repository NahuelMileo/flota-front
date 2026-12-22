import { Badge } from "@/components/ui/badge"
import { incomeTypeLabel, normalizeIncomeType } from "@/lib/income-type"

export function IncomeTypeBadge({ type }: { type: string | number }) {
  const isFreight = normalizeIncomeType(type) === "1"
  return (
    <Badge variant="outline" className={isFreight ? "border-success-border bg-success-surface text-success" : undefined}>
      {incomeTypeLabel(type)}
    </Badge>
  )
}
