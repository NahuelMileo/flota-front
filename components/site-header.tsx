"use client";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useDateFilter } from "@/context/date-filter-context";
import { useCurrency } from "@/context/currency-context";
import { usePathname } from "next/navigation";
import { DatePicker } from "./ui/date-picker";
import type { DisplayCurrency } from "@/lib/format";
import { NotificationsBell } from "@/components/notifications/notifications-bell";
import { ThemeToggle } from "@/components/theme-toggle";

const CURRENCIES: DisplayCurrency[] = ["USD", "BRL", "UYU"];

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/trips": "Viajes",
  "/camiones": "Camiones",
  "/mantenimientos": "Mantenimientos",
  "/mantenimientos/conceptos": "Conceptos de mantenimiento",
  "/cuentas-a-recibir": "Cuentas a recibir",
  "/ingresos": "Ingresos",
  "/egresos": "Egresos",
  "/costos": "Costos fijos",
  "/vencimientos": "Vencimientos",
  "/clientes": "Clientes",
  "/choferes": "Choferes",
  "/configuracion": "Configuración",
};

export function SiteHeader() {
  const pathname = usePathname();
  const { selectedDate, setSelectedDate } = useDateFilter();
  const { displayCurrency, setDisplayCurrency } = useCurrency();

  // Detectar si es una ruta de detalle y mostrar título apropiado
  const getTitleFromPathname = (path: string): string => {
    const segments = path.split("/").filter(Boolean);

    if (PAGE_TITLES[path]) {
      return PAGE_TITLES[path];
    }

    // Si es /trips/[id], mostrar "Ver viaje"
    if (segments[0] === "trips" && segments[1]) {
      return "Ver viaje";
    }

    // Si es /camiones/[id], mostrar "Detalle de camión"
    if (segments[0] === "camiones" && segments[1]) {
      return "Detalle de camión";
    }

    // Si es /mantenimientos/conceptos/[id], mostrar "Detalle de concepto"
    if (segments[0] === "mantenimientos" && segments[1] === "conceptos" && segments[2]) {
      return "Detalle de concepto";
    }

    // Para otras rutas, usar el último segmento capitalizado
    const lastSegment = segments.pop() || "Inicio";
    return lastSegment
      .replace(/^\w/, (c) => c.toUpperCase())
      .replace(/-/g, " ");
  };

  const title = getTitleFromPathname(pathname);

  const currencyToggle = (
    <div
      role="group"
      aria-label="Moneda de visualización"
      className="flex h-8 shrink-0 items-center gap-0.5 rounded-lg bg-muted p-0.5"
    >
      {CURRENCIES.map((cur) => (
        <button
          key={cur}
          type="button"
          aria-pressed={displayCurrency === cur}
          onClick={() => setDisplayCurrency(cur)}
          className={`flex h-full cursor-pointer items-center rounded-md px-2 text-xs font-medium transition-colors ${
            displayCurrency === cur
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {cur}
        </button>
      ))}
    </div>
  );

  const datePicker = (
    <DatePicker
      value={selectedDate}
      onChange={(d) => setSelectedDate(d ?? null)}
    />
  );

  // En el celular no entran título, moneda, mes y campanita en una fila de ~390px: el
  // título se partía en tres renglones y el mes quedaba cortado fuera de la pantalla.
  // Ahí la primera fila queda para navegar (menú, título, campanita) y moneda + mes
  // bajan a una segunda fila. Desde md vuelve a ser una sola fila.
  return (
    <header className="shrink-0 transition-[width,height] ease-linear">
      <div className="flex h-(--header-height) w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        {/* En el celular el menú se abre desde "Más" en la barra de abajo. */}
        <SidebarTrigger className="-ml-1 hidden shrink-0 md:inline-flex" />
        <Separator
          orientation="vertical"
          className="mx-2 hidden h-4 data-vertical:self-auto md:block"
        />
        <h1 className="min-w-0 truncate text-lg font-semibold tracking-tight">{title}</h1>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-2 md:flex">
            {currencyToggle}
            {datePicker}
          </div>
          <ThemeToggle />
          <NotificationsBell />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pb-2 md:hidden">
        {currencyToggle}
        {datePicker}
      </div>
    </header>
  );
}
