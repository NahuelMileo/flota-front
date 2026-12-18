// Widget de Kilometría para iPhone (app Scriptable): ingresos, egresos y balance del mes.
// Se copia desde Kilometría → Configuración → Widget. Instalación: docs/widget-iphone.md (back).
//
// El token se pide la primera vez que se ejecuta y queda en el Keychain del iPhone, no en este
// archivo. Solo puede leer estos tres números y se revoca desde la misma pantalla.

const API = "https://api.kilometria.com/api/widget/resumen-mes"
const APP = "https://kilometria.com/dashboard"
const TOKEN_KEY = "kilometria-widget-token"
const REFRESH_MINUTES = 30

const COLORS = {
  background: Color.dynamic(new Color("#F6F8F5"), new Color("#1C1C1E")),
  text: Color.dynamic(new Color("#111311"), new Color("#F5F5F5")),
  muted: Color.dynamic(new Color("#5F656E"), new Color("#9CA3AF")),
  positive: Color.dynamic(new Color("#13865A"), new Color("#34D399")),
  negative: Color.dynamic(new Color("#C62828"), new Color("#F87171")),
}
const SYMBOLS = { BRL: "R$", USD: "US$", UYU: "$U" }
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]

const files = FileManager.local()
const cachePath = files.joinPath(files.libraryDirectory(), "kilometria-widget.json")

function readCache() {
  try {
    return files.fileExists(cachePath) ? JSON.parse(files.readString(cachePath)) : null
  } catch {
    return null
  }
}

function clearCache() {
  if (files.fileExists(cachePath)) files.remove(cachePath)
}

// Devuelve { data, savedAt, stale } o { error }. Sin señal muestra lo último que se pudo leer.
async function load() {
  if (!Keychain.contains(TOKEN_KEY)) return { error: "Abrí el script en Scriptable para configurarlo" }
  const request = new Request(API)
  request.headers = { Authorization: `Bearer ${Keychain.get(TOKEN_KEY)}` }
  request.timeoutInterval = 15
  try {
    const data = await request.loadJSON()
    const status = request.response.statusCode
    if (status === 401 || status === 403) {
      clearCache()
      return { error: "El token ya no sirve. Generá otro en Configuración → Widget", unauthorized: true }
    }
    if (status !== 200 || !amounts(data)) throw new Error(`HTTP ${status}`)
    const fresh = { data, savedAt: Date.now() }
    files.writeString(cachePath, JSON.stringify(fresh))
    return fresh
  } catch (error) {
    // Un 401 llega sin cuerpo y loadJSON falla al leerlo: hay que mirar el estado igual.
    const status = request.response?.statusCode
    if (status === 401 || status === 403) {
      clearCache()
      return { error: "El token ya no sirve. Generá otro en Configuración → Widget", unauthorized: true }
    }
    const cached = readCache()
    return cached ? { ...cached, stale: true } : { error: "Sin conexión con Kilometría" }
  }
}

// Los montos vienen por moneda con la clave en minúscula: { currency: "BRL", brl: {...} }.
function amounts(data) {
  return data[data.currency.toLowerCase()]
}

// "." de miles a mano: Intl cambia según el idioma del iPhone.
function money(value, currency) {
  const digits = String(Math.abs(Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  return `${Math.round(value) < 0 ? "-" : ""}${SYMBOLS[currency] ?? currency} ${digits}`
}

function addText(stack, text, font, color, lines = 1) {
  const item = stack.addText(text)
  item.font = font
  item.textColor = color
  item.lineLimit = lines
  item.minimumScaleFactor = 0.6
  return item
}

function addAmount(stack, label, value, currency) {
  addText(stack, label, Font.systemFont(11), COLORS.muted)
  addText(stack, money(value, currency), Font.semiboldSystemFont(15), COLORS.text)
}

function buildWidget(result, family) {
  const widget = new ListWidget()
  widget.backgroundColor = COLORS.background
  widget.url = result.error ? undefined : APP
  widget.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000)
  widget.setPadding(14, 14, 14, 14)

  if (result.error) {
    addText(widget, "Kilometría", Font.semiboldSystemFont(13), COLORS.text)
    widget.addSpacer(6)
    addText(widget, result.error, Font.systemFont(12), COLORS.muted, 4)
    return widget
  }

  const { data, savedAt, stale } = result
  const { income, expense, balance } = amounts(data)
  const balanceColor = balance >= 0 ? COLORS.positive : COLORS.negative

  addText(widget, `${MONTHS[data.month - 1]} ${data.year}`, Font.mediumSystemFont(12), COLORS.muted)
  widget.addSpacer(4)

  if (family === "medium") {
    addText(widget, "Balance", Font.systemFont(11), COLORS.muted)
    addText(widget, money(balance, data.currency), Font.boldSystemFont(26), balanceColor)
    widget.addSpacer()
    const row = widget.addStack()
    const incomeColumn = row.addStack()
    incomeColumn.layoutVertically()
    addAmount(incomeColumn, "Ingresos", income, data.currency)
    row.addSpacer()
    const expenseColumn = row.addStack()
    expenseColumn.layoutVertically()
    addAmount(expenseColumn, "Egresos", expense, data.currency)
    row.addSpacer()
  } else {
    addText(widget, money(balance, data.currency), Font.boldSystemFont(20), balanceColor)
    widget.addSpacer()
    addAmount(widget, "Ingresos", income, data.currency)
    widget.addSpacer(2)
    addAmount(widget, "Egresos", expense, data.currency)
  }

  // Solo si los datos son viejos: con datos frescos la hora es ruido.
  if (stale) {
    const formatter = new DateFormatter()
    formatter.dateFormat = "dd/MM HH:mm"
    widget.addSpacer(2)
    addText(widget, `Sin conexión · ${formatter.string(new Date(savedAt))}`, Font.systemFont(9), COLORS.muted)
  }
  return widget
}

async function askToken() {
  const alert = new Alert()
  alert.title = "Token de Kilometría"
  alert.message = "Pegá el token que generaste en Configuración → Widget."
  alert.addSecureTextField("kmw_...")
  alert.addAction("Guardar")
  alert.addCancelAction("Cancelar")
  if ((await alert.presentAlert()) !== 0) return false
  const token = alert.textFieldValue(0).trim()
  if (!token) return false
  Keychain.set(TOKEN_KEY, token)
  clearCache()
  return true
}

async function menu() {
  const alert = new Alert()
  alert.title = "Widget de Kilometría"
  alert.addAction("Ver widget")
  alert.addAction("Cambiar token")
  alert.addDestructiveAction("Borrar token de este iPhone")
  alert.addCancelAction("Cerrar")
  return alert.presentSheet()
}

if (config.runsInWidget) {
  Script.setWidget(buildWidget(await load(), config.widgetFamily))
} else {
  let ready = true
  if (!Keychain.contains(TOKEN_KEY)) {
    ready = await askToken()
  } else {
    const choice = await menu()
    if (choice === 1) ready = await askToken()
    else if (choice === 2) {
      Keychain.remove(TOKEN_KEY)
      clearCache()
      ready = false
    } else if (choice !== 0) ready = false
  }
  if (ready) {
    let result = await load()
    if (result.unauthorized && (await askToken())) result = await load()
    await buildWidget(result, "medium").presentMedium()
  }
}
Script.complete()
