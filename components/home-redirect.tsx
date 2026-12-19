"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

/** Lo mismo que el script de `/`, que no corre al llegar navegando dentro de la app. */
export function HomeRedirect() {
  const router = useRouter()
  useEffect(() => {
    router.replace(localStorage.getItem("isAuthenticated") ? "/dashboard" : "/br")
  }, [router])
  return null
}
