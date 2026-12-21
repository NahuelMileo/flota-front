"use client"

// Paddle.js v2. El checkout se abre siempre con una transacción que arma el back
// (POST /api/billing/checkout): el navegador no elige precios, cantidades ni empresa.
// Paddle.js también abre solo el checkout cuando la página tiene ?_ptxn=txn_... en la URL,
// que es como llegan los links de pago de Paddle (ver app/pagar).

type PaddleEvent = { name?: string }

type PaddleGlobal = {
  Environment: { set(environment: "sandbox"): void }
  Initialize(options: {
    token: string
    checkout?: { settings?: { locale?: string } }
    eventCallback?: (event: PaddleEvent) => void
  }): void
  Checkout: {
    open(options: {
      transactionId: string
      settings?: { displayMode?: "overlay"; locale?: string; theme?: "light" | "dark" }
    }): void
  }
}

declare global {
  interface Window {
    Paddle?: PaddleGlobal
  }
}

const SCRIPT_URL = "https://cdn.paddle.com/paddle/v2/paddle.js"

/*
  Idioma del checkout. Paddle distingue "pt" (sale en portugués de Portugal: "encomenda",
  "Enviámos") de "pt-BR". Va como default en Initialize para que también lo use el checkout
  que Paddle.js abre solo en /pagar, y se repite al abrirlo desde Suscripción.
*/
export const CHECKOUT_LOCALE = "pt-BR"

const listeners = new Set<(event: PaddleEvent) => void>()
let loading: Promise<PaddleGlobal | null> | null = null

/** El token de cliente (test_... o live_...) es público: va al navegador a propósito. */
export function isPaddleConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN)
}

/** Escucha los eventos del checkout (checkout.completed, checkout.closed...). */
export function onPaddleEvent(listener: (event: PaddleEvent) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Carga e inicializa Paddle.js una sola vez. null si falta el token o el script no cargó. */
export function loadPaddle(): Promise<PaddleGlobal | null> {
  const token = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN
  if (!token) return Promise.resolve(null)
  if (loading) return loading

  loading = new Promise((resolve) => {
    const script = document.createElement("script")
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => {
      const paddle = window.Paddle
      if (!paddle) {
        resolve(null)
        return
      }
      if (process.env.NEXT_PUBLIC_PADDLE_ENV !== "production") paddle.Environment.set("sandbox")
      paddle.Initialize({
        token,
        checkout: { settings: { locale: CHECKOUT_LOCALE } },
        eventCallback: (event) => listeners.forEach((l) => l(event)),
      })
      resolve(paddle)
    }
    script.onerror = () => {
      // Permite reintentar si fue un corte de red.
      loading = null
      script.remove()
      resolve(null)
    }
    document.head.appendChild(script)
  })
  return loading
}
