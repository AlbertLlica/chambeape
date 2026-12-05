import { readFileSync } from "node:fs";
import path from "node:path";
import { raizMonorepo } from "./db";
import { normalizar, slugify } from "./texto";

/**
 * Catálogo de ubigeo del INEI (departamento → provincia → distrito), versionado en
 * packages/core/datos/ubigeo.csv. Evita escribir a mano nombres de provincias y distritos.
 */
export type FilaUbigeo = { ubigeo: string; departamento: string; provincia: string; distrito: string };

let cache: FilaUbigeo[] | null = null;

export function leerUbigeo(): FilaUbigeo[] {
  if (cache) return cache;
  const archivo = path.join(raizMonorepo(), "packages/core/datos/ubigeo.csv");
  cache = readFileSync(archivo, "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const [ubigeo, departamento, provincia, distrito] = l.split(",");
      return { ubigeo, departamento, provincia, distrito };
    });
  return cache;
}

/** "SAN JUAN DE LURIGANCHO" → "San Juan de Lurigancho" */
export function nombrePropio(s: string): string {
  const menores = new Set(["de", "del", "la", "las", "los", "el", "y"]);
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((p, i) => (i > 0 && menores.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

export type Lugar = { provinciaUbigeo: string | null; distritoUbigeo: string | null };

/**
 * Ubica una provincia/distrito dentro de una región a partir de un texto libre
 * ("Lima - Lima - Miraflores", "Distrito de Sicuani, provincia de Canchis").
 * Solo devuelve un lugar si el nombre aparece completo en el texto; si es ambiguo, null.
 */
export function ubicarEnRegion(texto: string | null | undefined, regionNombre: string): Lugar {
  const nada = { provinciaUbigeo: null, distritoUbigeo: null };
  const t = ` ${normalizar(texto)} `;
  if (!t.trim()) return nada;
  const dep = normalizar(regionNombre);
  const filas = leerUbigeo().filter((f) => normalizar(f.departamento) === dep);
  if (!filas.length) return nada;

  const contiene = (nombre: string) => t.includes(` ${normalizar(nombre)} `);
  // Distritos cuyo nombre aparece en el texto. Se prefieren los nombres largos ("San Juan de Miraflores" antes que "Miraflores").
  const distritos = filas.filter((f) => contiene(f.distrito)).sort((a, b) => b.distrito.length - a.distrito.length);
  const provincias = [...new Map(filas.filter((f) => contiene(f.provincia)).map((f) => [f.ubigeo.slice(0, 4), f])).values()];

  // Distrito dentro de una provincia mencionada (lo más fiable).
  for (const d of distritos) {
    if (provincias.some((p) => p.ubigeo.slice(0, 4) === d.ubigeo.slice(0, 4)) && normalizar(d.distrito) !== normalizar(d.provincia)) {
      return { provinciaUbigeo: d.ubigeo.slice(0, 4), distritoUbigeo: d.ubigeo };
    }
  }
  // Una sola provincia mencionada → provincia (y su distrito capital solo si se nombra explícitamente "distrito").
  if (provincias.length === 1) return { provinciaUbigeo: provincias[0].ubigeo.slice(0, 4), distritoUbigeo: null };
  // Un solo distrito con ese nombre en la región → sin ambigüedad.
  if (distritos.length) {
    const mismoNombre = distritos.filter((d) => normalizar(d.distrito) === normalizar(distritos[0].distrito));
    if (mismoNombre.length === 1) return { provinciaUbigeo: mismoNombre[0].ubigeo.slice(0, 4), distritoUbigeo: mismoNombre[0].ubigeo };
  }
  return nada;
}

export const slugLugar = (s: string) => slugify(s);
