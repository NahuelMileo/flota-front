# Flota — Mileo Express Fleet Management - Frontend

> Reglas obligatorias para agentes y developers: [`AGENTS.md`](./AGENTS.md). Este archivo describe cada pantalla y el porqué de sus decisiones.

Sistema de gestión de flotas de transporte. Next.js 16 + React 19, shadcn/ui, Tailwind CSS 4, Recharts, React Hook Form + Zod, TanStack Table v8.

**Locale:** es-UY · **Monedas soportadas:** BRL, USD, UYU

---

## Auth

- Login con email + password → sesión vía **cookies httpOnly** (no Bearer token, no JWT en localStorage)
- Signup con username, email, password (mín 8 chars, confirmación)
- Refresh automático en respuesta 401 (`fetchWithAuth`) vía `POST /api/auth/refresh`, con `credentials: "include"` — el refresh token no se maneja en el cliente, viaja en cookie
- Multitenant: al login, si no hay `tenantId` redirige a `/onboarding`
- Rol: `role` (`Member` | `Driver`) en localStorage, del login y de unirse a una empresa. El chofer va a `/portal` y `AuthGuard` lo saca del panel (el back igual le responde 403 a todo lo que no sea `/api/driver/**`)
- Crear o unirse a una empresa no devuelve el token en el body: el back pisa las cookies con el JWT nuevo (antes la sesión quedaba en 403 durante una hora)
- Onboarding: crear empresa (POST `/api/tenants`) o unirse con invite code (POST `/api/companies/join`)
- AuthGuard protege rutas del dashboard; GuestGuard protege rutas públicas
- Datos en localStorage: solo `tenantId` y `displayCurrency` — `accessToken`, `refreshToken`, `username`, `email`, `userId`, `tenantName` ya **no** se persisten en el cliente (migración a cookies httpOnly)

---

## Multi-moneda

- Toda respuesta de income, expense y costEntry incluye `value` (original) + `valueUSD`, `valueBRL`, `valueUYU` (convertidos al momento de creación)
- El usuario elige moneda de visualización (USD / BRL / UYU) desde el selector en el header → persiste en localStorage y en `/api/users/me/currency`
- **Contexto:** `CurrencyProvider` en `context/currency-context.tsx` — provee `displayCurrency`, `setDisplayCurrency`, `getDisplayValue(item)`
- **Formateo:** `formatCurrency(value, currency)` y `formatCurrency2(value, currency)` en `lib/format.ts`
  - USD → `U$S 518`, BRL → `R$ 3.000`, UYU → `UYU 20.488`
- `getDisplayValue(item)` elige el campo correcto (`valueUSD`/`valueBRL`/`valueUYU`). Si falta, usa `value`/`amount` **solo** si `item.currency` es la moneda elegida; si no, devuelve 0 (nunca suma un monto en otra moneda). Implementación única en `lib/currency.ts`: no duplicarla en componentes; pasá `currency` en el item.
- **Nunca usar `formatBRL`/`formatBRL2` para mostrar montos** — usar siempre `formatCurrency` con `displayCurrency`
- Tipos que tienen los 3 campos: `Income`, `Expense`, `CostEntry`, `CostTemplate`

---

## Landing (`/`, `/uy`, `/br`)

- `/` redirige: con la sesión iniciada a `/dashboard`, y si no siempre a `/br` (foco en Brasil). El selector de país (banderas en SVG, no emoji: en Windows no se ven) quedó comentado en `app/page.tsx`. `/uy` sigue publicada, pero solo entrando directo. `/uy` y `/br` tienen siempre a la vista el enlace a `/login`
- `/uy` y `/br` son la misma landing (`components/marketing/landing.tsx`) con `locale="es"` o `"pt"`. Todo lo que cambia por país (textos, moneda, matrículas, clientes, vencimientos, montos de la demo) está en `components/marketing/content.ts`: no hardcodear textos en los componentes
- Los montos de Uruguay son los de Brasil pasados a pesos (≈ 7,3 por real). El total "a cobrar" de la demo se calcula de `fletes`
- El movimiento vive en `use-landing-motion.ts` (atributos `data-*` + Web Animations + Lenis) y los estilos en `landing.css`, todo bajo `[data-kmbr]` para no tocar el panel
- `components/home` y `components/landing` son landings viejas que no usa ninguna ruta

---

## Dashboard (`/dashboard`)

- Balance del mes con `MonthBalance` (utilidad, margen, barra y composición ingresos/egresos con variación % vs mes anterior) — sin cards
- Gráfico de barras: comparativa últimos 6 meses (ingresos vs egresos)
- Filtro por mes/año (DateFilterContext compartido con todo el dashboard)
- Skeletons de carga para cada métrica

---

## Camiones (`/camiones`)

- Listado con tabla: Matrícula (link a detalle), Modelo, Año, Km actual, Km/mes estimado, Acciones
- Alta/Edición: `TruckForm` (React Hook Form + Zod) — matrícula (requerida), modelo, año, km iniciales (decimal, opcional), km mensuales estimados (opcional, tooltip explicativo) → POST/PUT `/api/trucks/{id}`
- El PUT preserva `currentKm` del estado existente (no es campo editable)
- Eliminación: AlertDialog de confirmación → DELETE `/api/trucks/{id}`
- Badge naranja "Falta configurar km estimados" en detalle si no tiene `estimatedMonthlyKm`

### Detalle de camión (`/camiones/[id]`)

- Header: matrícula, modelo, año, botón volver, link "Costos fijos"
- Balance del camión con `MonthBalance`; km, costo/km, ingreso/km, costo/km desde costos fijos (`monthlyCost / estimatedMonthlyKm`), km actual y km mensuales estimados van como `<dl>` en línea — sin cards
- Sección **Vencimientos** (`components/due-dates/truck-due-dates.tsx`): pendientes del camión, vencidos y próximos 365 días (`GET /api/due-dates/upcoming?days=365&truckId=`), con estado y avisos. "Nuevo vencimiento" abre el Sheet con el camión precargado y cada fila lleva al calendario en esa fecha. No depende del mes elegido
- Tabla de viajes del camión (filtrada por truckId)
- Tabla de ingresos del camión
- Tabla de egresos del camión

### Costos de camión (`/camiones/[id]/costos`)

- Tabla anual de costos fijos y variables (12 columnas, una por mes) — componente `CostTable`
- Fila "Costo x KM": usa `costPerKm` del summary del backend; si es null y el camión tiene `estimatedMonthlyKm`, calcula `monthTotal / estimatedMonthlyKm`
- PATCH `/api/costs/entries/{id}` para marcar pagado o editar monto
- DELETE para templates, entries e installment plans

---

## Viajes (`/trips`)

- **Viajes por completar** (`components/driver/trips-to-complete.tsx`), arriba de todo y de todos los meses: los que inició un chofer y a los que les faltan los km, la ruta o el cobro. Se completan en una sola pantalla (foto a la izquierda; km, ruta y cuenta a recibir a la derecha) → POST `/api/trips/{id}/complete`. Todo es opcional: se guarda lo que se sabe y el viaje sigue en la lista. El cobro se puede dejar para "Después" o marcar "No lleva" (vuelve vacío). Cada tramo es un viaje: SP → MVD es uno y MVD → SP otro.
- Filtros: por camión, por estado, y checkbox "Solo viajes abiertos" (InProgress) — activo por defecto muestra todos
- Viajes con estado InProgress o Scheduled siempre se muestran independientemente del filtro de mes
- Cantidad de viajes y km recorridos como línea de contexto sobre la tabla — sin cards
- Tabla: Salida, Ruta (origen → destino), Camión, Chofer, Km, Estado (badge con color), Acciones
- Alta: fecha salida, fecha llegada, origen, destino, camión (required), chofer, km, estado, notas → POST `/api/trips`
- Edición: mismos campos → PUT `/api/trips/{id}`
- Eliminación: AlertDialog → DELETE `/api/trips/{id}`
- Filtro por mes/año del contexto global

### Detalle de viaje (`/trips/[id]`)

- Header: título "origen → destino", fecha, botones editar/eliminar
- Info grid (2 col): datos del viaje + resumen financiero
- Resumen financiero: ingresos, egresos, utilidad, margen %, costo/km, ingreso/km
- Sección ingresos: lista + botón agregar ingreso (dialog)
- Sección egresos: lista + botón agregar egreso (dialog)
- Tabla de breakdown de egresos por tipo (%, monto)
- `FuelEfficiency`: km/L, costo/km, precio/L, tendencia, gráfico, tabla detalle

---

## Ingresos (`/ingresos`)

- Filtros: por camión, por tipo (Flete / Diarias / Otro)
- Total con `TotalLine` (cifra, conteo y variación %) — sin card
- Gráfico: ingresos por camión (barras, ordenado desc, "Sin asignar" para sin camión)
- Tabla: Cliente / detalle (`incomeLabel`), Valor (en moneda de visualización), Moneda original (badge), Camión (matrícula con el color del camión, ver `components/truck-plate.tsx`), Fecha, Tipo (badge), Acciones
- Alta: cliente (selector de la entidad Clientes) y detalle libre — hace falta uno de los dos (`IncomeClientFields`); sin detalle el back guarda el nombre del cliente —, valor, fecha, camión (opcional), tipo (Flete/Diarias/Otro), moneda (BRL/USD/UYU) → POST `/api/incomes`
  - Si tipo = Flete o Diarias: opción de crear egreso de salario para chofer (default 15%, configurable 0-100%)
- Edición: mismos campos pre-cargados → PUT `/api/incomes/{id}`
- Eliminación: AlertDialog → DELETE `/api/incomes/{id}`
- Exportar CSV: `incomes.csv` (descripción, valor, camión, fecha, tipo)
- Filtro por mes/año del contexto global
- **Enum normalización:** API devuelve `type` como string (`"Freight"`, `"Detention"` = diarias, `"Other"`). Opciones, etiquetas y `normalizeIncomeType()` viven en `lib/income-type.ts`; en tablas usar `IncomeTypeBadge`

---

## Egresos (`/egresos`)

- **Categorías dinámicas:** los egresos usan `ExpenseCategory` (`{ id, name, isDefault }`) de GET `/api/expense-categories` — ya no existe el enum numérico de 17 tipos ni `lib/expense-types.ts`
- Las categorías se administran desde `/configuracion`: alta, renombre en la fila, buscador (más de 10) y la cantidad de egresos de cada una. Borrar solo se habilita si `inUse` es false. El back rechaza nombres repetidos (sin acentos ni mayúsculas) con 400
- En los selectores, las 5 más usadas (`expenseCount`) van primero, en el grupo "Más usadas"
- Filtros: por camión, por categoría (`expenseCategoryId`)
- Filtro por camión también coincide por `truckLicensePlate` cuando `truckId` es null
- Total con `TotalLine` (si hay camión seleccionado, suma el costo fijo mensual del summary) — sin card
- Gráfico: egresos por categoría (barras, ordenado desc)
- Tabla: Nombre, Tipo (`categoryName` en texto plano), Valor (en moneda de visualización), Camión (matrícula con el color del camión), Fecha, Km, Litros, Acciones
- Alta: nombre (opcional), valor, fecha, camión (opcional), categoría, moneda (BRL/USD/UYU), km y litros si la categoría es combustible; km opcionales si es mantenimiento o borracharia (comparado sin acentos, `lib/expense-category-rules.ts`) → POST `/api/expenses`
- **Detección de combustible por nombre de categoría:** `isFuelCategory()` de `lib/expense-category-rules.ts` = `Diesel` (antes `Gasoil`), `Arla 32`, `Aceite`, sin distinguir acentos, espacios ni mayúsculas
- **Selector de categoría:** siempre `components/expense-category-select.tsx` (con buscador), en egresos, ingresos, costos fijos y conceptos
- Edición: mismos campos → PUT `/api/expenses/{id}`
- Eliminación: AlertDialog → DELETE `/api/expenses/{id}`
- Exportar CSV: `egresos.csv` (nombre, tipo, valor, camión, fecha, km, litros)
- Filtro por mes/año del contexto global

---

## Cuentas a Recibir (`/cuentas-a-recibir`)

- Reemplaza el Excel de cobranza: cada fila es un flete con una lista editable de **cobros** ("Adelanto 1", "Saldo", "Peaje"...) que suman exactamente el flete
- Filtros: por cliente, por camión, por estado (Pendiente / Parcial / Cobrado)
- Resumen (`components/receivables-summary.tsx`): la cifra a recibir, cuántos fletes la componen, cuánto se cobró del total, y una barra de proporción con los mismos verde/rojo de la grilla. Los totales se calculan con `useMemo`, no vienen del backend. Deliberadamente **no** son cards: la pantalla responde una sola pregunta (cuánto falta cobrar)
- Tabla: Fecha, Camión, Cliente, Cobros, Total, Ruta, Estado, Acciones
- **Cobros:** una pastilla por cobro (`PaymentPill` en `columns.tsx`): verde cobrado, amarilla parcial, roja pendiente. Al tocarla se cobra (monto y fecha reales, POST `/api/receivables/{id}/payments/{paymentId}/collect`) o se deshace (DELETE `/api/receivables/{id}/collections/{incomeId}`). Si entra menos, la diferencia queda pendiente en la misma pastilla. Los dos endpoints devuelven la cuenta, que reemplaza la fila
- **El estado es derivado** de los ingresos de cada cobro, y lo calcula el back, igual que `isOverdue`
- **Formulario** (`PaymentsEditor.tsx`, schema y armado del body en `receivable-schema.ts`):
  - Al elegir cliente se aplica su forma de cobro por defecto; se puede cambiar. Sin formas propias, 70/30
  - Mientras no se toquen los montos, cambiar flete o peaje vuelve a repartir (el peaje queda afuera). Al tocar un monto pasa a "Personalizada" y se avisa cuánto falta o sobra
  - **Con montos** (y siempre al editar) no se pide flete ni peaje: cada cobro es un nombre con su plata y el total es la suma. Lo que sigue vale para las formas por porcentaje
  - El flete se escribe **sin el peaje**, como en el contrato, y la API lo recibe sumado. El peaje va aparte y no entra en los porcentajes
  - Un cobro con % sigue al flete hasta que se escribe a mano; sin % arranca vacío. Los campos vacíos no se mandan
  - **El último cobro es el saldo** y se calcula solo (flete − los demás cobros). Si se escribe a mano, sirve de control: muestra la diferencia y "Usar el calculado".
  - Con el flete vacío, se completa con la suma de las partes
  - Cada cobro se puede partir en dos o quitar. Con plata adentro no se quita ni se baja de lo que ya entró, y no se ofrece cambiar la forma de cobro
  - La cuenta en centavos está en `lib/payment-terms.ts`: el último cobro absorbe el redondeo
- **Formas de cobro del cliente** (`components/client-payment-terms.tsx`, dentro de "Editar cliente"): plantillas de campos con una por defecto. Arranca "Con montos" (solo nombres; la plata se carga en cada cuenta) y se puede pasar a "Por porcentaje". Cada campo es solo un nombre: no hay tipos ni se interpreta lo que dice. El último cobro es el resto. Editarlas no cambia cuentas existentes
- El form vincula el viaje del camión **en la fecha de la cuenta**, nunca el que está en curso hoy (`useTripForDate` → `GET /api/trips/active?truckId=&date=`, igual que ingresos y egresos). Si no hay viaje ese día queda sin viaje. Al editar una cuenta, un ingreso, un egreso o un mantenimiento se conserva el viaje que tenía salvo que cambie el camión o la fecha (`useTripForEdit`); un ingreso que es cobro de una cuenta no cambia de viaje por la fecha
- Eliminación: AlertDialog que avisa cuántos cobros se borran junto con la cuenta → DELETE `/api/receivables/{id}`
- Exportar CSV: `cuentas-a-recibir.csv`
- Los cobros se muestran en la moneda del registro; los totales, en la de visualización

### Receivable
```
{ id, clientId, clientName, truckId, truckLicensePlate, truckColor, tripId?,
  dateUtc, currency, freightValue, collectedAmount, pendingAmount, status,
  netValue, payments[], notes, valueUSD, valueBRL, valueUYU }
```
- `freightValue` es con peaje; `netValue` es lo que se cobra, y `valueUSD/BRL/UYU` son `netValue` convertido. Los totales usan siempre `netValue`
- La API también acepta y devuelve descuentos (`discounts`, `discountAmount`), pero el front no los usa a propósito: si el cliente paga menos, se carga ese monto
- `payments[]`: `{ id, concept, amount, dueOn, isToll, collectedAmount, pendingAmount, status, isOverdue, collections[] }`; `collections[]`: `{ incomeId, amount, dateUtc }`
- `status` (cuenta y cobro): `"Pending"` | `"Partial"` | `"Collected"`
- `Income` suma `receivableId`, `receivableConcept` y `receivableClientName` cuando es el cobro de una cuenta

### Truck.color

Hex `#RRGGBB` opcional, editable en el ABM de camiones con una paleta predefinida. Es cómo se reconoce el camión de un vistazo en cuentas a recibir (en el Excel era el color de fondo de la fila).

También pinta la matrícula en `/ingresos`, `/egresos` y vencimientos con `TruckPlate` (`components/truck-plate.tsx`). En esas dos tablas es un punto del color al lado de la matrícula (el bloque pintado pesaba demasiado con muchas filas). Ingresos y egresos no traen el color en la respuesta: la página envuelve la tabla en `TruckColorsProvider` con `useTrucks()` y la celda (`TruckPlateCell`) lo busca por `truckId` o, si falta, por matrícula. Va por contexto para no meter los camiones en las deps de `getColumns`.

---

## Resúmenes de pantalla (patrón compartido)

Las pantallas **no** usan cards de KPI. Total, hecho y pendiente suelen ser el mismo dato visto de tres ángulos, así que se muestran como una cifra prominente, una línea de contexto y una barra de proporción:

- `components/proportion-summary.tsx` — "cuánto falta de X": headline + contexto + barra. Lo usan `/cuentas-a-recibir` (vía `receivables-summary.tsx`), `/costos/mensual` y `/costos`. Los colores de la barra son los mismos que usa la tabla de esa pantalla.
- `components/month-balance.tsx` — balance de un período: utilidad, margen, barra de egresos sobre ingresos y la composición con variación %. Lo usan `/dashboard`, `/camiones/[id]` y `/trips/[id]` (este último le pasa costo/km e ingreso/km como children y `period="en este viaje"`).
- `components/total-line.tsx` — una sola cifra con su conteo y variación, para `/ingresos` y `/egresos`.

Cifras siempre con `tabular-nums`, si no las columnas de números bailan al cambiar de ancho los dígitos.

**Ninguna pantalla del dashboard usa `Card`.** Las secciones se separan con un `<h2 className="border-b pb-2 font-semibold">` y espaciado — incluidos los charts y las listas de movimientos. Los datos que acompañan a una cifra (km, ratios por km, fechas) van como `<dl>` en línea, no como una caja por dato. En `month-balance.tsx` la utilidad va en verde y la pérdida en rojo, con el texto ("de utilidad" / "de pérdida") diciendo lo mismo para no depender solo del color.

---

## Celular (debajo de 768px, `useIsMobile`)

El panel se usa mucho desde el teléfono (cargar egresos, mirar el mes). Reglas que ya están aplicadas:

- **Navegación (`mobile-bottom-nav.tsx`):** barra fija abajo con Inicio, Viajes, Egresos, Camiones y "Más" (abre el sidebar con el resto). El contenedor del layout reserva su alto (`pb-[calc(4rem+env(safe-area-inset-bottom))]`) y `app/layout.tsx` exporta `viewportFit: "cover"` para que el safe area de iOS funcione. Lo activo va en `text-foreground`, no en color.
- **Header (`site-header.tsx`):** primera fila título (cortado con `truncate`) + tema + campanita, sin el botón de menú (lo reemplaza "Más"); moneda y mes bajan a una segunda fila. Desde `md` es una sola fila con el botón de menú.
- **Color:** los botones principales quedan neutros (`primary`). El verde ya significa utilidad/ingresos/al día (`success`); un botón verde de "Agregar egreso" mezclaría la señal.
- **Margen de página:** `p-4 md:p-6` en el contenedor raíz de cada pantalla.
- **`DataTable` como lista:** debajo de 768px cada fila es un ítem: dato principal arriba, cifra a la derecha, acciones al final y el resto como "Encabezado valor" en un renglón chico (los vacíos se omiten). El rol se deduce (primera columna = principal, id `value` = cifra, id `actions` = acciones) o se fija con `meta: { mobile: "primary" | "amount" | "hidden" }` (tipado en `types/tanstack-table.d.ts`). En celular no hay orden por columna: vale el `initialSorting`.
- **Sheets:** ancho completo en el celular (`w-full`, `sm:w-3/4`); el sidebar móvil fija su propio ancho.
- **Formulario de egreso:** fecha y camión en una fila; por gasto, valor + moneda (solo el código) en una fila, después categoría y al final el nombre.
- **Egresos:** "Agregar egreso" es un botón fijo abajo (respeta `safe-area-inset-bottom`); va encima de la barra de navegación y la página suma `pb-20`. "Egresos por categoría" es un ranking con barras horizontales (8 visibles + "Ver N más"), no un gráfico de columnas.
- **Configuración:** las secciones son una fila desplazable arriba, no la columna lateral.
- **Detalles (viaje, camión, costos del camión):** flecha de volver alineada arriba, título `text-xl` en el celular, el modelo del camión baja a su propio renglón.
- **Inputs de fecha en iOS:** `globals.css` les saca el ancho mínimo nativo de Safari, que los hacía salirse del panel.
- Botones de alta: siempre "Agregar …", nunca "Añadir".
- Pendiente: la matriz de `cost-table.tsx` sigue con scroll horizontal y primera columna fija (se rehace con el rework de costos fijos).

## Portal del chofer (`/portal`) y Choferes (`/choferes`)

- `/portal` vive fuera de `(dashboard)`: sin sidebar ni filtros, pensado para el celular. Tres acciones (iniciar viaje, terminar viaje, subir comprobante) en un `Sheet` de abajo (no `Drawer`: vaul se ve trabado en iOS), "Mis viajes" (los que inició o terminó él, sin montos) y "Mis envíos" con el motivo si la oficina descartó algo. No muestra montos ni otros camiones.
- **Manejar es aparte del acceso:** un administrador o alguien de oficina con camión asignado ve "Mi portal de chofer" en el menú (`useMyAccess`, GET `/api/users/me/access`) y en el portal tiene "Ir al panel" en vez de "Salir". `role` en localStorage solo distingue a quien es *solo* chofer (`Driver`).
- **Roles (Configuración → Equipo, `components/team-section.tsx`):** lista de participantes, con acceso (Administrador, Oficina, Solo chofer) y camión que maneja. API: GET `/api/team`, PUT `/api/team/{id}` `{ access, truckId }`, solo administradores. Nadie cambia su propio acceso; cambiar el de otro le cierra la sesión.
- Iniciar viaje: si la oficina dejó un viaje programado para el camión para hoy (±1 día), se inicia ese; si no, se crea uno con origen y destino "A definir" que completa la oficina. Al iniciar solo se pide la foto, sin km ni comentario. La foto del tablero es obligatoria para iniciar y terminar; en un comprobante es opcional.
- Los km que escribe el chofer son orientativos: los que cuentan los carga la oficina en `/choferes` mirando la foto ("Confirmar km"), y avisa si no cierran con la última lectura del camión.
- Fotos: `PhotoInput` (`components/driver/photo.tsx`) abre la cámara trasera (`capture="environment"`) o la galería y comprime a 1600 px JPEG (`compressImage` en `lib/driver.ts`). Se suben como `FormData`: `fetchWithAuth` no pone `Content-Type` cuando el body es `FormData`.
- Las fotos de la bandeja son `<img src>` directo a `/api/driver-submissions/{id}/photos/{photoId}` (la cookie viaja porque es el mismo sitio).
- `/choferes` tiene dos pestañas. Bandeja: inicios y fines de viaje pendientes, y todo lo confirmado o descartado, con `ReviewSheet`. Choferes: invitar con un código de 24 h que ya trae el camión, y cambiar el camión de cada chofer. Solo un administrador gestiona choferes (si no, se ve un aviso).
- Los comprobantes se cargan en **`/egresos`**, en cadena: aviso "N comprobantes por cargar" (de todos los meses, sin el filtro de mes) → `PendingReceipts` (`components/driver/receipt-queue.tsx`). A la izquierda la pila de fotos (`receipt-stack.tsx`: 3 visibles, la de arriba es la actual), a la derecha `AddExpenseForm` con la prop `receipt`, que guarda uno o varios egresos en un solo pedido. "Dejar para después" la manda al final. Los peajes no se imputan al viaje (`isTollCategory`).
- Lo pendiente de los choferes sale de un solo estado por tipo (`lib/pending-store.ts`; `pending-receipts.ts` y `pending-trips.ts`): aviso, sidebar, barra del celular y campanita. Se refetchea en vivo con el evento `DriverActivityChanged` y al volver a la pestaña.
- **Avisos push con la app cerrada** (`lib/push.ts`, `public/sw.js`, `components/notifications/push-settings.tsx`): se activan por equipo desde la campanita o Configuración → Avisos (`?seccion=avisos`). En iPhone solo funcionan con la app agregada a la pantalla de inicio (`app/manifest.ts`). Necesitan https. `pushUserId` en localStorage sobrevive al logout: al volver a entrar el mismo usuario se reactivan; si entra otro, se cortan. El service worker no cachea nada a propósito. API: GET `/api/push/public-key` (null = servidor sin claves), POST `/api/push/subscribe` y `/unsubscribe`
- La campanita suma los viajes que nadie revisó (sin km); no se marcan como leídos, se van al completarlos.
- Eliminar (en `ReviewSheet`, `DELETE /api/driver-submissions/{id}`) borra el envío y sus fotos para siempre, sin motivo ni aviso al chofer; el viaje queda. No aparece si el comprobante tiene egresos.
- Descartar no borra la foto (el chofer suele tirar el papel): se recupera desde `/choferes` → Descartados → "Volver a pendientes". Cada egreso con `driverSubmissionId` tiene un botón para ver su comprobante.
- El prototipo (`/chofer`, `/bandeja`, `lib/driver-prototype-store.ts`) sigue en su lugar y no se usa desde acá. Se reusaron la foto y la revisión.

## Movimiento

La landing tiene que impresionar; el dashboard lo abre alguien a las 6am para saber cuánto tiene que cobrar. Acá el movimiento sólo avisa que algo cambió y acusa el click — nada de scroll reveals ni lenis dentro del dashboard (eso vive sólo en `components/home/*`).

- **Tokens en `globals.css`:** `--dur-fast` (120ms, hover/press), `--dur-base` (200ms, entradas/salidas/color/layout), `--dur-figure` (420ms, cifras y barras) y una sola curva, `--ease-emphasis`, disponible como utilidad `ease-emphasis`. Si algo necesita una cuarta duración, casi siempre está animando lo que no debería.
- **Guard global de reduced motion** al final de `globals.css`: apaga todo de una. Nada de lo que se anima es información, así que no hace falta una variante por componente.
- **Clases compartidas:** `.fv-rise` (entrada de contenido que reemplaza un skeleton, ya aplicada en `DataTable`, `MonthBalance` y `ProportionSummary`) y `.fv-flash` (destello de fila recién creada).
- **Cifras:** `components/animated-figure.tsx` — `<AnimatedCurrency>` y `<AnimatedPercent>` transicionan cuando cambia el dato (mes, moneda, un cobro). Lo usan `total-line`, `month-balance` y los headlines de `ProportionSummary`, que por eso recibe `headline` como `ReactNode` y no como string. El hook es `hooks/use-animated-value.ts`; **no** usar el contador de la landing (`components/home/cinema/animated-number.tsx`), que cuenta desde cero al entrar en viewport.
- **Recargas:** `components/refreshing.tsx` — con datos ya en pantalla, un refetch los apaga al 60% en vez de volver a los skeletons. Los skeletons son para la primera carga (`isLoading && !data`), si no cambiar de mes parpadea. Aplicado en `/dashboard` y `/cuentas-a-recibir`; replicarlo en el resto de las pantallas con filtro de mes.
- **Tablas:** cuando las filas tienen `id`, `DataTable` lo usa como `getRowId` — de ahí salen la salida en fade de la fila borrada, el destello de la recién creada y que el rojo→verde de cuentas a recibir transicione en vez de saltar (la celda es el mismo nodo, sólo cambia la clase).
- **Sidebar:** el riel del ítem activo viaja con `layoutId` por grupo.
- **Charts:** Recharts por defecto tarda 1.5s y rebota; las series van con `animationDuration={450}` y `ease-out`. El cursor de hover viene con `fill: #ccc` fijo, que en tema oscuro es un bloque blanquecino: se apaga en `globals.css` (`.dark .recharts-tooltip-cursor`). Las utilidades que trae shadcn para esto sólo aplican dentro de su `ChartContainer`, que estos gráficos no usan.
- **Las columnas de `DataTable` tienen que ser estables (`useMemo`), y el estado que cambia seguido no puede entrar en `getColumns`.** Cada llamada a `getColumns` crea funciones `cell` nuevas, y `flexRender` las usa como *tipo* de componente: con una identidad nueva React desmonta y vuelve a montar **todas** las celdas. Eso mata cualquier animación dentro de una celda y hace trabajo de más en cada render. En `/cuentas-a-recibir` el `busyId` del cobro en curso viaja por `CollectingReceivableContext` justo por esto: estaba en las deps del memo y cambiaba dos veces por cobro, así que el botón se recreaba en el medio y no había transición posible. Medido: con las columnas estables el nodo sobrevive y el color interpola rojo→verde en ~200ms; sin eso, salta.
- **Cuentas a recibir:** la celda de monto es **un solo** botón para cobrado y pendiente, y el diálogo decide adentro qué pregunta (deshacer contra elegir fecha). Eran dos ramas distintas, y por eso cada cobro montaba un botón nuevo: el rojo→verde no tenía desde dónde transicionar y la fecha de cobro aparecía de golpe empujando la fila. Con el nodo compartido el color transiciona solo y la fecha se abre y se cierra animando su altura (`AnimatePresence` + `height: auto`, con `initial={false}` para que al cargar la grilla no se abran todas). Si alguna vez se vuelven a separar las dos ramas, se pierden las dos cosas.

  Dos consecuencias de que el nodo ahora sobreviva, que antes quedaban tapadas porque el árbol se reemplazaba entero:
  - **El diálogo se cierra a mano** (`isDialogOpen` en la celda). `AlertDialogAction` es un `Button` común, no un `Close` — sólo `AlertDialogCancel` cierra. Antes el diálogo desaparecía porque cobrar destruía el árbol que lo contenía. El resto de la app usa `AlertDialogAction` para borrar, donde la fila se va y el diálogo se va con ella.
  - **La celda no se apaga mientras viaja el pedido** (queda `disabled` con `cursor-wait`, sin `opacity`). Un `opacity-60` sobre el rojo pleno se lee como un flash blanco justo antes de la transición de color, y salta de golpe porque `opacity` no está entre las propiedades que transicionan.

---

## Métricas / Cálculos clave

| Métrica | Fórmula |
|---|---|
| Balance neto | ingresos - egresos |
| Variación % | (actual - anterior) / anterior × 100 |
| Costo/km (combustible) | Σ(valor combustible) / Σ(km combustible) |
| Costo/km (viajes) | Σ(todos egresos) / Σ(km de viajes) |
| Costo/km (costos fijos) | monthlyCost / estimatedMonthlyKm — nunca hardcodear km |
| Ingreso/km | Σ(ingresos) / Σ(km de viajes) |
| Eficiencia km/L | Σ(km) / Σ(litros) |
| Margen | utilidad / ingresos × 100 |

**Categorías combustible** (para filtros km/L y costo/km): se detectan por nombre de categoría con `isFuelCategory()` — `Diesel`/`Gasoil`, `Arla 32`, `Aceite`

---

## Modelos de datos

### Truck
```
{ id, licensePlate, model?, year?, currentKm?, estimatedMonthlyKm?, lastKmUpdatedAt?, color? }
```
- `currentKm`: solo lectura desde frontend (no editable en formulario, se preserva en PUT)
- `estimatedMonthlyKm`: usado para calcular costo/km — nunca hardcodear un valor fijo

### Trip
```
{ id, departureDate, arrivalDate, origin, destination, truckId, truckLicensePlate, driverName, kilometers, status, notes }
```
Status API (string): `"Scheduled"`, `"InProgress"`, `"Completed"`, `"Cancelled"` — EditTripForm mapea a `"1"`/`"2"`/`"3"`/`"4"` internamente

### Income
```
{ id, description, value, valueUSD, valueBRL, valueUYU, currency, truckId, truckLicensePlate, dateUtc, type, tripId?, clientId?, clientName?, receivableId?, receivableConcept?, receivableClientName? }
```
- `type` (API string): `"Freight"` = Flete, `"Other"` = Otro — usar `normalizeIncomeType()` para mapear a `"1"`/`"2"`
- `currency` (API string): `"USD"` | `"BRL"` | `"UYU"`

### Expense
```
{ id, date, createdAt, expenseCategoryId, categoryName, value, valueUSD, valueBRL, valueUYU, currency, truckId, truckLicensePlate, name, kilometers, liters, tripId? }
```
- `expenseCategoryId` + `categoryName`: referencia a la categoría dinámica (ver Egresos) — reemplazó al viejo enum numérico `type`
- `currency` (API string): `"USD"` | `"BRL"` | `"UYU"`

### ExpenseCategory
```
{ id, name, isDefault }
```
- GET/POST/PUT/DELETE `/api/expense-categories` — administradas por el usuario en `/configuracion`

### CostEntry
```
{ id, name, amount, valueUSD?, valueBRL?, valueUYU?, type, scope?, isPaid, truckId?, truckLicensePlate?, month?, year?, ... }
```
- `amount`: valor original; usar `valueUSD`/`valueBRL`/`valueUYU` para mostrar en moneda de visualización
- Edición de monto (PATCH) siempre envía el valor en moneda original

### CostTemplate
```
{ id, name, amount, valueUSD?, valueBRL?, valueUYU?, type, scope, truckId?, isActive, expenseCategoryId, categoryName, truckLicensePlate? }
```

---

## Costos fijos (`/costos`)

- Lista de templates de costos fijos de la empresa (scope: `PerTruck` | `CompanyWide`)
- CRUD de templates → GET/POST/PUT/DELETE `/api/costs/templates`
- Al crear se puede elegir el último mes (`endMonth`/`endYear`) y marcar lo pasado como pagado (`markPastAsPaid`). Sin fin, el back genera hasta 12 meses desde hoy, sin huecos
- **Terminar** (`components/end-cost-dialog.tsx`, POST `/templates/{id}/end`): elige el último mes, conserva lo anterior y borra lo posterior; el back lo rechaza si hay meses pagados después. **Eliminar** borra todo, también lo pagado: el texto tiene que decirlo. Las dos acciones están en `/costos` y en `/camiones/[id]/costos`
- Mes y año se eligen con `components/month-year-fields.tsx`, no con `<input type="month">`
- Resumen con `ProportionSummary` en moneda de visualización — sin cards
- Link a "Vista mensual" del mes actual

### Vista mensual (`/costos/mensual?month=2026-04`)

- Una sola llamada: GET `/api/costs/monthly?month=X&year=Y` (sin truckId = todas las entries del tenant)
- Entries agrupadas por `truckId`; `truckId === null` → bucket "Sin camión"
- Resumen con `ProportionSummary` (total, pagado, pendiente) en moneda de visualización — sin cards
- Por grupo: subtotal pagado/total + costo/km si el camión tiene `estimatedMonthlyKm`
- Badge "Falta configurar" si el camión no tiene `estimatedMonthlyKm`
- Marcar pagado: PATCH `/api/costs/entries/{id}` `{ isPaid }`
- Editar monto (solo si `!isPaid`): PATCH `/api/costs/entries/{id}` `{ amount }`
- Los company-wide ya vienen prorrateados con `truckId` asignado por el backend

---

## Mantenimientos (`/mantenimientos`)

- CRUD de mantenimientos de camiones, con conceptos administrables en `/mantenimientos/conceptos`
- Tipos: `Maintenance` y `MaintenanceConcept` en `types/maintenance.ts`; hook `use-maintenance-concepts.ts`
- `Maintenance` sigue el patrón multi-moneda (`value`, `valueUSD`, `valueBRL`, `valueUYU`)
- Se vincula a una categoría de egreso (`expenseCategoryId`) y opcionalmente a un egreso (`expenseId`) o viaje (`tripId`) existente
- **Estado de mantenimientos** (`components/maintenance-fleet-status.tsx`), abajo de la tabla: cada camión+concepto en un solo grupo — **Vencidos**, **Próximos** y **Al día** (este último ordenado por el más reciente). Cada grupo muestra 10 y "Ver N más"; sin paginación real a propósito (para revisar vencidos se quieren ver todos, y son pocas filas). Si hay filtro de camión o concepto, se repite como chip arriba de la sección con una ✕ para sacarlo. Sale de `GET /api/maintenance-alerts/status`, que el back calcula en el momento: **no** se arma con los avisos de la campanita, porque esos solo se recalculan cuando se carga algo del camión y pueden estar viejos. Respeta los filtros de camión y concepto, no el mes. Se refetchea con `MaintenanceAlertsChanged` y después de cada alta/edición/baja

---

## Vencimientos (`/vencimientos`)

- Reemplaza Google Calendar para seguros, SUCTA, libretas de propiedad, habilitaciones MTOP y otros trámites. Backend: `flota-back/docs/due-dates.md`
- **Vista calendario** (`components/due-dates/month-calendar.tsx`): grilla mensual armada con date-fns (semana arranca el lunes), sin librería de calendario ni marco exterior. **Cada vencimiento se pinta con el color del camión** (`truckColor`, el mismo del ABM y de cuentas a recibir, texto con `readableTextColor`); los de la empresa o de camiones sin color van en gris. Como el color es del camión, el estado va como ícono: triángulo + anillo rojo si está vencido, reloj si está en aviso, tilde y tachado si está hecho. En la lista y el Dashboard la matrícula usa `components/due-dates/truck-plate.tsx`. Click en un día → Sheet de alta con esa fecha; click en un chip → Sheet de edición con "Marcar como hecho"/"Reabrir" y "Eliminar". Pide `GET /api/due-dates?from&to&truckId` con el rango visible de la grilla
- **Vista lista:** `DataTable` con los del mes. Es la vista por defecto en el celular (7 columnas no entran)
- `?fecha=yyyy-MM-dd` (desde la campanita o el Dashboard) mueve el calendario a ese mes y resalta el día; `?vista=lista` abre la lista
- Formulario `components/due-dates/due-date-form.tsx`: tipo, título (obligatorio solo si es "Otro"), camión o "Empresa", fecha, avisos (chips 30/15/7/3/1 + días a mano, máx. 5, default 7 y 1) y notas
- **El estado lo calcula el backend** (`Scheduled`, `Upcoming`, `DueToday`, `Overdue`, `Completed`) con la fecha de hoy en Montevideo; el front solo lo muestra. Colores y labels en `lib/due-date-format.ts` (`DUE_DATE_STATUS_TONE`, `DUE_DATE_STATUS_LABELS`)
- **Fechas:** `dueOn` es `yyyy-MM-dd`. Nunca `new Date("2026-09-20")` (UTC → en Uruguay cae el día anterior): usar `parseIsoDate` / `toIsoDate`
- **Campanita** (`components/notifications/notifications-bell.tsx`): una sola para mantenimientos y vencimientos, con dos secciones y el contador sumado; abre en la sección que tiene algo sin leer. Los avisos salen de `DueDateRemindersProvider` (`context/due-date-reminders-context.tsx`, `GET /api/due-dates/notifications`), que también refetchea al volver a la pestaña porque el cambio de día no dispara ningún evento. **Lo leído es por usuario** (lo guarda el back por usuario): si el dueño marca un aviso como leído, a otro usuario de la empresa le sigue apareciendo sin leer. Un aviso leído vuelve a quedar sin leer cuando pasa de etapa (7 días → 1 día → hoy → vencido). **Los avisos de mantenimiento se pueden borrar**, de a uno (✕) o todos ("Borrar todas", con confirmación en el lugar porque un AlertDialog cerraría el popover): `DELETE /api/maintenance-alerts/{id}` y `DELETE /api/maintenance-alerts`. Borrar también es por usuario, y si el mantenimiento empeora el back crea un aviso nuevo que vuelve a aparecer. Los vencimientos de documentos no se borran desde la campanita
- **Dashboard:** `components/due-dates/upcoming-due-dates.tsx` debajo del gráfico (`GET /api/due-dates/upcoming?days=30`). Sin cards, como el resto: `<h2>` con divisoria y link "Ver calendario", un `<dl>` en línea (vencidos, hoy, esta semana, próximos 30 días) y la lista de los próximos 5 con divisorias horizontales. No depende del mes elegido en el header

### DueDate
```
{ id, type, title?, dueOn, truckId?, truckLicensePlate?, truckColor?, notes?, reminderDaysBefore[], completedAt?, daysRemaining, status, isRead }
```
- `type` (API string): `"Insurance"` | `"Sucta"` | `"PropertyTitle"` | `"MtopPermit"` | `"Other"`

---

## Lecturas de odómetro

- `OdometerReading` (`types/odometer.ts`) registra actualizaciones de `currentKm` del camión, con `source`: `"Manual"`, `"FuelExpense"`, `"MaintenanceExpense"`, `"TripStart"`, `"TripEnd"`
- Hook `use-odometer-readings.ts`
- `currentKm` del camión ya no se actualiza solo manualmente: se alimenta también desde gastos de combustible/mantenimiento y desde el inicio/fin de viajes

---

## Autorización de asistentes de IA (`/oauth/authorize`)

- Pantalla de consentimiento OAuth del servidor MCP (flota-back, `docs/mcp-plan.md`): ChatGPT/Claude abren esta URL con `client_id`, `redirect_uri`, `code_challenge`, `state`, `scope`, `resource`
- Llama a `POST /api/oauth/authorize/validate` y muestra: cliente (con dominio verificado si es CIMD), empresa, permisos de solo lectura y a qué host se vuelve
- **Permitir** → `POST /api/oauth/authorize/approve`; **Cancelar** → `/deny`. Las dos devuelven `redirectUrl` y la pantalla solo hace `window.location.assign`: **nunca armar URLs de redirección en el front**
- Errores: 403 `owner_required` → "Solo el dueño de la flota puede conectar"; error con `redirectUrl` → vuelve a la aplicación; error sin `redirectUrl` → se muestra y no redirige
- Usa `fetchWithSession` (`lib/api.ts`): igual que `fetchWithAuth` pero sin redirigir sola al login; ante 401 limpia la sesión local y va a `/login?returnTo=<esta URL>`
- `returnTo` (`lib/return-to.ts`): login y GuestGuard solo aceptan paths del mismo origen con pathname `/oauth/authorize` (evita open redirect)
- `next.config.ts` agrega `X-Frame-Options: DENY` y `frame-ancestors 'none'` en `/oauth/*` (anti-clickjacking)
- **Configuración → Asistentes IA** (`components/ai-connections-section.tsx`): muestra la URL del conector (`NEXT_PUBLIC_API_URL` + `/mcp`) para pegar en ChatGPT/Claude y lista las conexiones activas (`GET /api/mcp/connections`: cliente, dominio verificado, quién conectó, alta y último uso). **Desconectar** → `DELETE /api/mcp/connections/{id}` con AlertDialog; corta el acceso en la siguiente pregunta del asistente. Solo Owner: con 403 muestra un mensaje en lugar de la lista
- **Configuración → Widget** (`components/widget-section.tsx`): copiar el script de Scriptable (`public/widget-iphone.js`) y generar o revocar el token (`GET/POST/DELETE /api/widget/token`), que se muestra una sola vez. El script lee `GET /api/widget/resumen-mes` de `api.kilometria.com` con ese token; si cambia esa respuesta, cambia el script, y cada uno tiene que volver a copiarlo

---

## Arquitectura

- **Autenticación:** `fetchWithAuth()` en `lib/api.ts` — envía `credentials: "include"` (cookies httpOnly), refresca en 401 vía `POST /api/auth/refresh`. Acepta rutas relativas (`fetchWithAuth("/api/trucks")`) y las resuelve contra `NEXT_PUBLIC_API_URL`; usar siempre rutas relativas, no repetir el env var en los call sites. Para fetch sin auth (login/signup) usar `apiUrl(path)` del mismo módulo
- **Filtro global de fecha:** `DateFilterContext` en `context/date-filter-context.tsx`, provisto en el layout del dashboard
- **Moneda de visualización:** `CurrencyProvider` en `context/currency-context.tsx`, provisto en el layout del dashboard (wrappea a DateFilterProvider)
- **Filtros de listado:** `components/filter-select.tsx` — `<FilterSelect label value onChange options allLabel />`. Un filtro no es un campo de formulario (no se completa, describe el estado de la vista), así que va sin marco, con el label adentro del control ("Camión · Todos") y el valor resaltado cuando el filtro está activo. `null` significa sin filtrar; el componente se encarga de la opción "todos". No repetir bloques de `<Select>` sueltos por página: dentro de un formulario sí va el `<Select>` con borde
- **Tablas:** componente genérico compartido `components/data-table.tsx` (TanStack Table) con búsqueda, ordenamiento, paginación y export CSV opcional — lo usan **todas** las rutas con listados; no crear data-tables locales por ruta. Para listados que la API pagina y filtra (como `/clientes`), pasar la prop `serverSide={{ page, pageCount, onPageChange, search, onSearchChange }}`: la tabla muestra las filas tal como llegan y delega paginado y búsqueda, en vez de filtrar en memoria solo la página visible.

  Las únicas dos tablas que **no** pasan por `DataTable` son las que no son un listado plano: `components/cost-table.tsx` (matriz concepto × 12 meses con primera columna fija) y la tabla agrupada por camión de `/costos/mensual`. Mantienen a mano el mismo encabezado (`text-xs font-medium text-muted-foreground`), sin marco exterior y con divisorias horizontales.
- **Camiones:** hook `useTrucks()` en `hooks/use-trucks.ts` para cargar la lista de camiones (solo lectura) — no duplicar el fetch en cada página
- **Formularios:** React Hook Form + Zod en todos los CRUD; campos numéricos opcionales usan `setValueAs` (no `valueAsNumber`) para evitar conflictos con el resolver
- **Enum normalización en formularios de edición:** la API devuelve strings (`"Freight"`, `"InProgress"`) — siempre normalizar antes de usar como defaultValue en selects numéricos (`normalizeIncomeType`, mapeo de status en EditTripForm)
- **Tipos compartidos:** `types/truck.ts`, `types/costs.ts`, `types/expense-category.ts` — no duplicar tipos localmente
- **Tiempo real:** `RealtimeProvider` (`context/realtime-context.tsx`) abre **una** conexión SignalR para todo el dashboard; cada pantalla se suscribe con `useRealtimeEvent("MaintenanceAlertsChanged" | "DueDatesChanged", refetch)`. Los eventos no traen datos: siempre se refetchea el GET
  - La conexión reintenta siempre (también si la sesión estaba vencida al abrir) y, al reconectar o volver de segundo plano, dispara todos los eventos para recuperar lo perdido. Los refetch en vivo son silenciosos: sin esqueleto ni error
  - `DriverActivityChanged` refresca Viajes, la bandeja de Choferes y los pendientes, y muestra un cartel (`components/driver/driver-activity-toasts.tsx`)
- **Notificaciones:** `sonner` (toast) — `position` y `richColors` se configuran globalmente en el `<Toaster />` de `app/layout.tsx`; no pasarlos por llamada
- **Monitoreo:** Sentry (`sentry.client.config.ts`, `sentry.server.config.ts`)
