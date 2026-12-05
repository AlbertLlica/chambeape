/** Parámetros de la URL de búsqueda (/trabajos). Todo es GET: las URLs se comparten y funcionan sin JavaScript. */
export const CLAVES = ["q", "region", "provincia", "carrera", "nivel", "regimen", "sueldo", "modalidad", "sector", "publicado", "orden"] as const;
export type Clave = (typeof CLAVES)[number];
export type ValoresFiltro = Partial<Record<Clave, string>>;

/** URL de /trabajos con los valores actuales más los cambios (undefined o "" quita el parámetro). Siempre vuelve a la página 1. */
export function urlTrabajos(actual: ValoresFiltro, cambios: ValoresFiltro = {}) {
  const u = new URLSearchParams();
  for (const k of CLAVES) {
    const v = k in cambios ? cambios[k] : actual[k];
    if (v) u.set(k, v);
  }
  // Sin departamento la provincia no tiene sentido
  if (!u.get("region")) u.delete("provincia");
  // El orden por defecto no va en la URL: "relevancia" si hay texto de búsqueda, "cierre" si no
  if (u.get("orden") === ordenPorDefecto(u.get("q"))) u.delete("orden");
  if (!u.get("q") && u.get("orden") === "relevancia") u.delete("orden");
  const s = u.toString();
  return s ? `/trabajos?${s}` : "/trabajos";
}

export const OPCIONES_SUELDO = [
  ["1500", "S/ 1,500+"],
  ["3000", "S/ 3,000+"],
  ["5000", "S/ 5,000+"],
  ["8000", "S/ 8,000+"],
] as const;

export const OPCIONES_PUBLICADO = [
  ["1", "Últimas 24 h"],
  ["3", "Últimos 3 días"],
  ["7", "Última semana"],
] as const;

export const ordenPorDefecto = (q?: string | null) => (q ? "relevancia" : "cierre");

/** Órdenes disponibles: "Más relevantes" solo cuando se buscó un texto. */
export const ordenes = (q?: string) => (q ? ORDENES : ORDENES.filter(([k]) => k !== "relevancia"));

export const ORDENES = [
  ["relevancia", "Más relevantes"],
  ["cierre", "Cierran primero"],
  ["recientes", "Más recientes"],
  ["sueldo", "Mayor sueldo"],
] as const;

/** Cuántos filtros (sin contar búsqueda ni orden) hay activos: para el botón "Filtros (n)". */
export const cuantosFiltros = (v: ValoresFiltro) =>
  CLAVES.filter((k) => k !== "q" && k !== "orden" && v[k]).length;
