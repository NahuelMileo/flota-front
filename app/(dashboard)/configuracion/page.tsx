"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { copyText } from "@/lib/clipboard"
import { fetchWithAuth } from "@/lib/api"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { BellRing, Bot, Check, Copy, CreditCard, Pencil, RefreshCw, Trash2, Users, Tag, Lock, Smartphone, X } from "lucide-react"
import { PushSettingsSection } from "@/components/notifications/push-settings"
import { TeamSection } from "@/components/team-section"
import { WidgetSection } from "@/components/widget-section"
import { AiConnectionsSection } from "@/components/ai-connections-section"
import { SubscriptionSection } from "@/components/subscription-section"
import type { ExpenseCategory } from "@/types/expense-category"
import { asksForOptionalKilometers, isFuelCategory } from "@/lib/expense-category-rules"
import { normalizeText } from "@/lib/normalize-text"

type JoinCode = { code: string; expiresAtUtc: string }

function InviteCodeSection() {
  const [joinCode, setJoinCode] = useState<JoinCode | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  function startCountdown(expiresAtUtc: string) {
    if (timerRef.current) clearInterval(timerRef.current)
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAtUtc).getTime() - Date.now()) / 1000))
      setSecondsLeft(diff)
      if (diff === 0) {
        clearInterval(timerRef.current!)
        setJoinCode(null)
      }
    }
    tick()
    timerRef.current = setInterval(tick, 1000)
  }

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current) }, [])

  async function handleGenerate() {
    const tenantId = localStorage.getItem("tenantId")
    if (!tenantId) return
    setIsGenerating(true)
    try {
      const res = await fetchWithAuth(
        `/api/tenants/${tenantId}/join-codes`,
        { method: "POST" }
      )
      if (!res.ok) throw new Error()
      const data: JoinCode = await res.json()
      setJoinCode(data)
      startCountdown(data.expiresAtUtc)
    } catch {
      toast.error("Error al generar el código")
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleCopy() {
    if (!joinCode) return
    if (!(await copyText(joinCode.code))) {
      toast.error("No se pudo copiar. Copialo a mano.")
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const minutes = Math.floor(secondsLeft / 60)
  const seconds = secondsLeft % 60
  const isExpiringSoon = secondsLeft <= 60 && secondsLeft > 0

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 border-b pb-2 font-semibold">
        <Users className="size-4 text-muted-foreground" />
        Invitar a alguien
      </h2>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Generá un código para que un nuevo usuario se una a tu empresa con acceso de oficina. Vale 5 minutos y se usa una sola vez. Para sumar un chofer, usá el código de{" "}
          <Link href="/choferes" className="underline underline-offset-4">
            Choferes
          </Link>
          .
        </p>

        {joinCode && secondsLeft > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center justify-between rounded-md border bg-muted/40 px-4 py-2.5">
                <span className="font-mono text-lg font-semibold tracking-widest">
                  {joinCode.code}
                </span>
                <span className={`text-xs tabular-nums ${isExpiringSoon ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                  {minutes}:{String(seconds).padStart(2, "0")}
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 gap-1.5"
                onClick={handleCopy}
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? "Copiado" : "Copiar"}
              </Button>
            </div>
            <Button
              size="sm"
              variant="ghost"
              className="w-fit gap-1.5 text-muted-foreground"
              onClick={handleGenerate}
              disabled={isGenerating}
            >
              <RefreshCw className="size-3.5" />
              Generar nuevo código
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            className="w-fit"
            onClick={handleGenerate}
            disabled={isGenerating}
          >
            {isGenerating ? "Generando..." : "Generar código de invitación"}
          </Button>
        )}
      </div>
    </section>
  )
}

// Nombres que activan funciones (litros, km, salario del chofer): renombrarlos las corta.
function hasNameBasedBehavior(name: string): boolean {
  return isFuelCategory(name) || asksForOptionalKilometers(name) || normalizeText(name).includes("salari")
}

function sortByName(list: ExpenseCategory[]): ExpenseCategory[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
}

function usageLabel(category: ExpenseCategory): string {
  if (category.expenseCount > 0) {
    return `${category.expenseCount} ${category.expenseCount === 1 ? "egreso" : "egresos"}`
  }
  return category.inUse ? "En uso" : "Sin uso"
}

function CategoryRow({
  category,
  onRenamed,
  onDelete,
}: {
  category: ExpenseCategory
  onRenamed: (updated: ExpenseCategory) => void
  onDelete: (category: ExpenseCategory) => void
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [name, setName] = useState(category.name)
  const [isSaving, setIsSaving] = useState(false)
  const trimmed = name.trim()
  const canSave = trimmed.length >= 2 && trimmed.length <= 100 && trimmed !== category.name

  function cancel() {
    setName(category.name)
    setIsEditing(false)
  }

  async function save() {
    if (!canSave) {
      if (trimmed === category.name) setIsEditing(false)
      return
    }
    setIsSaving(true)
    try {
      const res = await fetchWithAuth(`/api/expense-categories/${category.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      })
      if (res.status === 400) {
        toast.error("Ya existe una categoría con ese nombre.")
        return
      }
      if (!res.ok) throw new Error()
      onRenamed(await res.json())
      setIsEditing(false)
      toast.success("Categoría renombrada")
    } catch {
      toast.error("Error al renombrar la categoría")
    } finally {
      setIsSaving(false)
    }
  }

  if (isEditing) {
    return (
      <li className="flex flex-col gap-1.5 py-2">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <Input
            autoFocus
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel()
            }}
            aria-label="Nuevo nombre de la categoría"
            className="h-8 flex-1"
          />
          <Button type="submit" size="icon-sm" aria-label="Guardar nombre" disabled={!canSave || isSaving}>
            <Check className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Cancelar" onClick={cancel}>
            <X className="size-4" />
          </Button>
        </form>
        {hasNameBasedBehavior(category.name) && (
          <p className="text-xs text-muted-foreground">
            Por su nombre, esta categoría pide litros o km al cargar un egreso, o se usa para el salario del chofer.
            Con otro nombre puede dejar de hacerlo.
          </p>
        )}
      </li>
    )
  }

  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="truncate text-sm">{category.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{usageLabel(category)}</span>
      </div>
      <div className="flex shrink-0 items-center">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Renombrar ${category.name}`}
          className="text-muted-foreground"
          onClick={() => setIsEditing(true)}
        >
          <Pencil className="size-4" />
        </Button>
        {category.inUse ? (
          // Se borra solo lo que no se usa: así no queda ningún egreso sin categoría.
          <Button
            variant="ghost"
            size="icon-sm"
            disabled
            aria-label={`${category.name} está en uso y no se puede eliminar`}
            title="Está en uso: no se puede eliminar"
            className="text-muted-foreground"
          >
            <Trash2 className="size-4" />
          </Button>
        ) : (
          <AlertDialog>
            <AlertDialogTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Eliminar ${category.name}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </Button>
              }
            />
            <AlertDialogContent size="sm">
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar categoría?</AlertDialogTitle>
                <AlertDialogDescription>
                  Se eliminará la categoría <strong>{category.name}</strong>. No tiene egresos cargados.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => onDelete(category)}>
                  Eliminar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </li>
  )
}

function CategoriesSection() {
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [newName, setNewName] = useState("")
  const [isAdding, setIsAdding] = useState(false)
  const [search, setSearch] = useState("")

  useEffect(() => {
    loadCategories()
  }, [])

  async function loadCategories() {
    setIsLoading(true)
    try {
      const res = await fetchWithAuth(`/api/expense-categories`)
      if (!res.ok) throw new Error()
      setCategories(sortByName(await res.json()))
    } catch {
      toast.error("Error al cargar categorías")
    } finally {
      setIsLoading(false)
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    setIsAdding(true)
    try {
      const res = await fetchWithAuth(
        `/api/expense-categories`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        }
      )
      if (res.status === 400) {
        toast.error("Ya existe una categoría con ese nombre.")
        return
      }
      if (!res.ok) throw new Error()
      const created: ExpenseCategory = await res.json()
      setCategories((prev) => sortByName([...prev, created]))
      setNewName("")
      toast.success("Categoría creada")
    } catch {
      toast.error("Error al crear categoría")
    } finally {
      setIsAdding(false)
    }
  }

  async function handleDelete(category: ExpenseCategory) {
    try {
      const res = await fetchWithAuth(
        `/api/expense-categories/${category.id}`,
        { method: "DELETE" }
      )
      if (res.status === 400) {
        toast.error("Esta categoría está en uso y no se puede eliminar.")
        return
      }
      if (!res.ok) throw new Error()
      setCategories((prev) => prev.filter((c) => c.id !== category.id))
      toast.success("Categoría eliminada")
    } catch {
      toast.error("Error al eliminar categoría")
    }
  }

  const query = normalizeText(search.trim())
  const visible = query ? categories.filter((c) => normalizeText(c.name).includes(query)) : categories

  return (
    <section className="flex flex-col gap-3">
      <h2 className="border-b pb-2 font-semibold">Categorías de egresos</h2>

      {/* Add form */}
      <form onSubmit={handleAdd} className="flex gap-2">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nueva categoría"
          maxLength={100}
          className="flex-1"
        />
        <Button type="submit" disabled={isAdding || newName.trim().length < 2} size="sm" className="border-primary">
          Agregar
        </Button>
      </form>

      {categories.length > 10 && (
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Buscar entre ${categories.length} categorías`}
          aria-label="Buscar categoría"
        />
      )}

      {/* List */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay categorías registradas.</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ninguna categoría coincide con la búsqueda.</p>
      ) : (
        <ul className="divide-y">
          {visible.map((cat) => (
            <CategoryRow
              key={cat.id}
              category={cat}
              onRenamed={(updated) =>
                setCategories((prev) => sortByName(prev.map((c) => (c.id === updated.id ? updated : c))))
              }
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function ChangePasswordSection() {
  const router = useRouter()
  const MINIMUM_PASSWORD_LENGTH = 8
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isLoading, setIsLoading] = useState(false)

  function validateForm() {
    const newErrors: Record<string, string> = {}

    if (!currentPassword.trim()) {
      newErrors.currentPassword = "La contraseña actual es requerida"
    }

    if (!newPassword.trim()) {
      newErrors.newPassword = "La contraseña nueva es requerida"
    } else if (newPassword.length < MINIMUM_PASSWORD_LENGTH) {
      newErrors.newPassword = `La contraseña debe tener al menos ${MINIMUM_PASSWORD_LENGTH} caracteres`
    }

    if (!confirmPassword.trim()) {
      newErrors.confirmPassword = "Debe confirmar la contraseña"
    } else if (newPassword !== confirmPassword) {
      newErrors.confirmPassword = "Las contraseñas no coinciden"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    if (!validateForm()) return

    setIsLoading(true)

    try {
      const res = await fetchWithAuth(
        `/api/users/me/password`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentPassword,
            newPassword,
          }),
        }
      )

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        const msg: string = data.message || ""
        if (res.status === 400 && msg.startsWith("Current password")) {
          setErrors({ currentPassword: "La contraseña actual es incorrecta" })
        } else if (res.status === 400 && msg.toLowerCase().includes("weak patterns")) {
          setErrors({ newPassword: "La contraseña contiene patrones comunes débiles. Elegí una más única." })
        } else if (res.status === 400 && msg.toLowerCase().includes("too weak")) {
          setErrors({ newPassword: "La contraseña es muy débil. Combiná mayúsculas, minúsculas, números y símbolos." })
        } else {
          toast.error(msg || "Error al cambiar la contraseña")
        }
        setIsLoading(false)
        return
      }

      toast.success("Contraseña actualizada correctamente")
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      setErrors({})

      setTimeout(async () => {
        try {
          await fetchWithAuth("/api/auth/logout", { method: "POST" })
        } catch {
          // igual limpiamos el estado local aunque el logout remoto falle
        }
        localStorage.removeItem("isAuthenticated")
        localStorage.removeItem("username")
        localStorage.removeItem("email")
        localStorage.removeItem("userId")
        localStorage.removeItem("tenantId")
        localStorage.removeItem("tenantName")
        localStorage.removeItem("displayCurrency")
        router.push("/login")
      }, 1500)
    } catch {
      toast.error("Error al cambiar la contraseña")
      setIsLoading(false)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="border-b pb-2 font-semibold">Cambiar contraseña</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="current-password" className="text-sm font-medium">
            Contraseña actual
          </label>
          <Input
            id="current-password"
            type="password"
            placeholder="Ingresá tu contraseña actual"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value)
              if (errors.currentPassword) {
                setErrors((prev) => {
                  const updated = { ...prev }
                  delete updated.currentPassword
                  return updated
                })
              }
            }}
          />
          {errors.currentPassword && (
            <p className="text-xs text-destructive">{errors.currentPassword}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="new-password" className="text-sm font-medium">
            Contraseña nueva
          </label>
          <Input
            id="new-password"
            type="password"
            placeholder="Ingresá tu nueva contraseña"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value)
              if (errors.newPassword) {
                setErrors((prev) => {
                  const updated = { ...prev }
                  delete updated.newPassword
                  return updated
                })
              }
            }}
          />
          {errors.newPassword && (
            <p className="text-xs text-destructive">{errors.newPassword}</p>
          )}
          <p className="text-xs text-muted-foreground">
            Mínimo {MINIMUM_PASSWORD_LENGTH} caracteres
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="confirm-password" className="text-sm font-medium">
            Confirmar contraseña
          </label>
          <Input
            id="confirm-password"
            type="password"
            placeholder="Confirmá tu nueva contraseña"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value)
              if (errors.confirmPassword) {
                setErrors((prev) => {
                  const updated = { ...prev }
                  delete updated.confirmPassword
                  return updated
                })
              }
            }}
          />
          {errors.confirmPassword && (
            <p className="text-xs text-destructive">{errors.confirmPassword}</p>
          )}
        </div>

        <Button type="submit" disabled={isLoading} className="w-full border-primary sm:w-auto">
          {isLoading ? "Cambiando..." : "Cambiar contraseña"}
        </Button>
      </form>
    </section>
  )
}

export default function ConfiguracionPage() {
  const [activeSection, setActiveSection] = useState(
    () => new URLSearchParams(window.location.search).get("seccion") ?? "equipo"
  )

  const sections = [
    { id: "equipo", label: "Equipo", icon: Users },
    { id: "categorias", label: "Categorías", icon: Tag },
    { id: "avisos", label: "Avisos", icon: BellRing },
    { id: "seguridad", label: "Seguridad", icon: Lock },
    { id: "asistentes", label: "Asistentes IA", icon: Bot },
    { id: "widget", label: "Widget", icon: Smartphone },
    { id: "suscripcion", label: "Suscripción", icon: CreditCard },
  ]

  return (
    <div className="p-4 md:p-6 flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">Administrá la configuración de tu empresa</p>

      {/* En el celular el menú de secciones ocupaba media pantalla y el formulario quedaba
          en la otra mitad, con los campos cortados: ahí va arriba como fila desplazable y
          el contenido usa todo el ancho. Desde md vuelve a ser la columna lateral. */}
      <div className="flex max-w-5xl flex-col gap-4 md:flex-row md:gap-6">
        <nav
          aria-label="Secciones de configuración"
          className="-mx-4 flex gap-1 overflow-x-auto [scrollbar-width:none] border-b px-4 pb-2 md:mx-0 md:w-48 md:shrink-0 md:flex-col md:border-b-0 md:px-0 md:pb-0"
        >
          {sections.map((section) => {
            const Icon = section.icon
            return (
              <button
                key={section.id}
                type="button"
                aria-current={activeSection === section.id ? "page" : undefined}
                onClick={() => setActiveSection(section.id)}
                className={cn(
                  "flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors md:gap-3",
                  activeSection === section.id
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                <span>{section.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Content */}
        <div className="flex-1 space-y-4 min-w-0">
          {activeSection === "equipo" && (
            <div className="space-y-8">
              <TeamSection />
              <InviteCodeSection />
            </div>
          )}
          {activeSection === "categorias" && <CategoriesSection />}
          {activeSection === "avisos" && <PushSettingsSection />}
          {activeSection === "seguridad" && <ChangePasswordSection />}
          {activeSection === "asistentes" && <AiConnectionsSection />}
          {activeSection === "widget" && <WidgetSection />}
          {activeSection === "suscripcion" && <SubscriptionSection />}
        </div>
      </div>
    </div>
  )
}
