// Minúsculas y sin acentos: "pedagio" encuentra "Pedágio".
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}
