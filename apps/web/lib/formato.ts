import { hoyLima } from "@chambea/core";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];

export const soles = (n: number | null | undefined) =>
  n == null ? "No especificado" : `S/ ${n.toLocaleString("es-PE")}`;

export function fechaCorta(f: string | null | undefined) {
  if (!f) return "—";
  const [, m, d] = f.split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
}

export function fechaLarga(f: string | null | undefined) {
  if (!f) return "—";
  const [a, m, d] = f.split("-").map(Number);
  return `${d} de ${MESES_LARGOS[m - 1]} de ${a}`;
}

function diasEntre(desde: string, hasta: string) {
  const a = Date.UTC(+desde.slice(0, 4), +desde.slice(5, 7) - 1, +desde.slice(8, 10));
  const b = Date.UTC(+hasta.slice(0, 4), +hasta.slice(5, 7) - 1, +hasta.slice(8, 10));
  return Math.round((b - a) / 864e5);
}

export type EstadoCierre = { texto: string; tono: "urgente" | "pronto" | "ok" | "vencida" | "gris"; dias: number | null };

export function estadoCierre(fechaCierre: string | null): EstadoCierre {
  if (!fechaCierre) return { texto: "Fecha en las bases", tono: "gris", dias: null };
  const d = diasEntre(hoyLima(), fechaCierre);
  if (d < 0) return { texto: `Cerró el ${fechaCorta(fechaCierre)}`, tono: "vencida", dias: d };
  if (d === 0) return { texto: "Cierra hoy", tono: "urgente", dias: d };
  if (d === 1) return { texto: "Cierra mañana", tono: "urgente", dias: d };
  if (d <= 5) return { texto: `Cierra en ${d} días`, tono: "pronto", dias: d };
  return { texto: `Quedan ${d} días`, tono: "ok", dias: d };
}

/**
 * Título legible para listados: quita el prefijo burocrático y deja el puesto.
 * "Contratación Administrativa de Servicios de un (a) Analista Legal para…" → "Analista Legal para…".
 * Si al quitarlo queda muy poco, devuelve el original. La ficha siempre muestra el título completo.
 */
export function tituloCorto(titulo: string) {
  const m = titulo.match(/contrataci[oó]n\s+administrativa\s+de\s+servicios/i);
  // Solo si la frase está al inicio (tras "CAS 130-2026 Convocatoria para la…" como mucho)
  if (!m || m.index! > 60) return titulo;
  let resto = titulo.slice(m.index! + m[0].length);
  const PREFIJOS = [
    /^\s*(?:por\s+)?suplencia(?:\s+temporal)?/i,
    /^\s*de(?=\s)/i,
    /^\s*(?:un\s*\(\s*a\s*\)|un\s*\/\s*a|una?)(?=[\s(])/i,
    /^\s*\(\s*\d{1,2}\s*\)/,
    /^\s*[:–-]/,
  ];
  for (let cambio = true; cambio; ) {
    cambio = false;
    for (const re of PREFIJOS) {
      const r = resto.replace(re, "");
      if (r !== resto) {
        resto = r;
        cambio = true;
      }
    }
  }
  resto = resto.trim();
  if (resto.length < 6) return titulo;
  return resto.charAt(0).toUpperCase() + resto.slice(1);
}

export const plural =(n: number, uno: string, varios: string) => `${n.toLocaleString("es-PE")} ${n === 1 ? uno : varios}`;
