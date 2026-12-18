/**
 * Copia texto y devuelve si se pudo. `navigator.clipboard` solo existe en https o localhost:
 * entrando por la IP de la red local es undefined, y ahí se usa el método viejo del navegador.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Permiso denegado: se intenta con el método viejo.
  }

  const previousFocus = document.activeElement
  const textarea = document.createElement("textarea")
  textarea.value = text
  textarea.readOnly = true
  // 16px evita que iOS haga zoom al enfocar.
  textarea.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px"
  document.body.appendChild(textarea)
  try {
    textarea.focus({ preventScroll: true })
    textarea.setSelectionRange(0, text.length)
    return document.execCommand("copy")
  } catch {
    return false
  } finally {
    textarea.remove()
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true })
  }
}
