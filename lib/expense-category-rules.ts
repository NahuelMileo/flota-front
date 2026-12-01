// Las categorías sembradas están en portugués ("Manutenção", "Borracharia"), pero cada
// empresa puede renombrarlas o crear las suyas ("Mantenimiento", "Gomería"...): se
// comparan normalizadas, sin acentos.
function normalize(name: string): string {
  return name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function isMaintenanceCategory(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = normalize(name);
  return n.includes("manuten") || n.includes("mantenim");
}

export function isTireShopCategory(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = normalize(name);
  return n.includes("borrach") || n.includes("gomeri");
}

// Categorías que piden km opcionales (además de combustible): actualizan el odómetro
// y los avisos de mantenimiento.
export function asksForOptionalKilometers(name: string | null | undefined): boolean {
  return isMaintenanceCategory(name) || isTireShopCategory(name);
}
