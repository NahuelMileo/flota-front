"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { loadPaddle, onPaddleEvent } from "@/lib/paddle"

// Link de pago por defecto de Paddle (Paddle > Checkout > Checkout settings): kilometria.com/pagar.
// Paddle manda acá los mails para pagar o cambiar el medio de pago, con ?_ptxn=txn_... en la URL,
// y Paddle.js abre el checkout solo al inicializarse. La página es pública y no lee datos de nadie.
// En portugués porque la abren los clientes de Brasil, igual que la landing.

export default function PagarPage() {
  const [state, setState] = useState<"loading" | "ready" | "done" | "unavailable">("loading")

  useEffect(() => {
    const unsubscribe = onPaddleEvent((event) => {
      if (event.name === "checkout.completed") setState("done")
    })
    loadPaddle().then((paddle) => setState(paddle ? "ready" : "unavailable"))
    return unsubscribe
  }, [])

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="font-medium">Kilometria</span>
      {state === "loading" && <p className="text-sm text-muted-foreground">Carregando o pagamento…</p>}
      {state === "ready" && (
        <p className="max-w-sm text-sm text-muted-foreground">
          Se o pagamento não abrir, use o link do e-mail que você recebeu ou fale com a gente pelo e-mail de contato do
          site.
        </p>
      )}
      {state === "done" && <p className="text-sm">Pagamento recebido. Obrigado!</p>}
      {state === "unavailable" && (
        <p className="max-w-sm text-sm text-muted-foreground">
          Não foi possível carregar o pagamento agora. Tente de novo em alguns minutos.
        </p>
      )}
      <Link href="/" className="text-sm underline underline-offset-4">
        Voltar ao site
      </Link>
    </main>
  )
}
