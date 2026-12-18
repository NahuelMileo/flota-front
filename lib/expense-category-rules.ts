import { normalizeText } from "@/lib/normalize-text";

// Las categorías sembradas están en portugués ("Manutenção", "Borracharia"), pero cada
// empresa puede renombrarlas o crear las suyas ("Mantenimiento", "Gomería"...): se
// comparan normalizadas, sin acentos.
export function isMaintenanceCategory(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = normalizeText(name);
  return n.includes("manuten") || n.includes("mantenim");
}

export function isTireShopCategory(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = normalizeText(name);
  return n.includes("borrach") || n.includes("gomeri");
}

// Los peajes no se imputan al viaje.
export function isTollCategory(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = normalizeText(name);
  return n.includes("pedagi") || n.includes("peaje");
}

// Categorías que piden km opcionales (además de combustible): actualizan el odómetro
// y los avisos de mantenimiento.
export function asksForOptionalKilometers(name: string | null | undefined): boolean {
  return isMaintenanceCategory(name) || isTireShopCategory(name);
}

// Categorías que piden litros y km. Se comparan sin acentos, espacios ni guiones:
// "Arla32" y "Arla 32" son la misma. "gasoil" es el nombre anterior de "Diesel".
const FUEL_CATEGORY_KEYS = new Set(["diesel", "gasoil", "arla32", "aceite"]);

export function isFuelCategory(name: string | null | undefined): boolean {
  if (!name) return false;
  return FUEL_CATEGORY_KEYS.has(normalizeText(name).replace(/[\s_-]/g, ""));
}
