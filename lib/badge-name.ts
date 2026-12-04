/** Palabras que van pegadas al apellido o nombre siguiente ("de la Torre", "del Río"). */
const CONNECTORS = new Set(["de", "del", "la", "las", "los", "y", "san", "da", "van", "von"]);

function cap(word: string): string {
  if (CONNECTORS.has(word.toLocaleLowerCase("es-CO"))) return word.toLocaleLowerCase("es-CO");
  return word.charAt(0).toLocaleUpperCase("es-CO") + word.slice(1).toLocaleLowerCase("es-CO");
}

/**
 * Nombre para la escarapela: primer nombre + primer apellido.
 * Con 4 partes o más se asume "nombre nombre apellido apellido"; con 3, "nombre apellido apellido".
 * Es una suposición: en el panel se puede corregir a mano antes de imprimir.
 */
export function badgeName(full: string): string {
  const words = full.trim().split(/\s+/).filter(Boolean).map(cap);
  const groups: string[] = [];
  let pending: string[] = [];
  for (const w of words) {
    if (CONNECTORS.has(w)) {
      pending.push(w);
      continue;
    }
    groups.push([...pending, w].join(" "));
    pending = [];
  }
  if (pending.length) groups.push(pending.join(" "));
  if (groups.length <= 2) return groups.join(" ");
  if (groups.length === 3) return `${groups[0]} ${groups[1]}`;
  return `${groups[0]} ${groups[2]}`;
}
