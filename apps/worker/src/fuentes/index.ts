import type { ConvocatoriaEntrada } from "@chambea/core/ingesta";

/**
 * Una fuente devuelve convocatorias en el formato común. Para agregar una nueva
 * (p. ej. un portal oficial), crea un objeto Fuente que descargue y transforme
 * sus datos, y añádelo a `fuentes()`.
 *
 * Usa solo fuentes públicas oficiales o con permiso. No hagas scraping de portales
 * privados de empleo: sus términos lo prohíben.
 */
export type Fuente = {
  nombre: string;
  obtener: () => Promise<ConvocatoriaEntrada[]>;
};

/** Feed JSON que ya viene en formato ConvocatoriaEntrada[] (tu propio scraper, un socio, una hoja exportada…). */
export function fuenteJson(url: string): Fuente {
  return {
    nombre: `json:${new URL(url).host}`,
    async obtener() {
      const res = await fetch(url, { headers: { "user-agent": "ChambeaPE-bot/1.0 (+contacto)" }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
      const datos = await res.json();
      if (!Array.isArray(datos)) throw new Error(`${url} no devolvió un arreglo`);
      return datos as ConvocatoriaEntrada[];
    },
  };
}

export function fuentes(): Fuente[] {
  const urls = (process.env.FUENTES_JSON ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [
    ...urls.map(fuenteJson),
    // ...aquí tus adaptadores: { nombre: "talento-peru", obtener: async () => [...] }
  ];
}
