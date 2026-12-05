import { NIVELES, REGIMENES, type NivelClave, type RegimenClave } from "@chambea/core";
import { buscar, type Orden } from "@/lib/consultas";
import { ipDe, permitir } from "@/lib/seguridad";

const de = <T extends string>(v: string | null, valores: object) => (v && Object.hasOwn(valores, v) ? (v as T) : undefined);
/** Entero en [min, max]; cualquier otra cosa (NaN, Infinity, negativos, texto) → porDefecto. */
const entero = (v: string | null, min: number, max: number, porDefecto: number | undefined) => {
  const n = Number(v);
  return v && Number.isInteger(n) && n >= min && n <= max ? n : porDefecto;
};
const texto = (v: string | null, max: number) => (v ? v.slice(0, max) : undefined);

/** API pública de solo lectura (para una futura app móvil o widgets). */
export async function GET(req: Request) {
  const ip = ipDe(req.headers);
  if (ip && !permitir(`api:${ip}`, 60, 60_000)) {
    return Response.json({ error: "Demasiadas solicitudes" }, { status: 429, headers: { "Retry-After": "60" } });
  }
  const u = new URL(req.url).searchParams;
  const r = await buscar({
    q: texto(u.get("q"), 100),
    region: texto(u.get("region"), 60),
    carrera: texto(u.get("carrera"), 80),
    nivel: de<NivelClave>(u.get("nivel"), NIVELES),
    regimen: de<RegimenClave>(u.get("regimen"), REGIMENES),
    sueldoMin: entero(u.get("sueldo"), 1, 1_000_000, undefined),
    orden: de<Orden>(u.get("orden"), { relevancia: 1, cierre: 1, recientes: 1, sueldo: 1 }) ?? "cierre",
    pagina: entero(u.get("pagina"), 1, 500, 1),
    porPagina: entero(u.get("porPagina"), 1, 50, 20),
  });
  return Response.json(r, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
