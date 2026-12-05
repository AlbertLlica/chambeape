import { getDb, hoyLima, NIVELES } from "@chambea/core";
import { enviarEmail } from "@chambea/core/email";
import { importarLote } from "@chambea/core/ingesta";
import { carreras, convocatoriaCarreras, convocatorias, instituciones, regiones, suscriptores } from "@chambea/core/schema";
import { and, eq, exists, gt, gte, isNull, lt, or, sql } from "drizzle-orm";
import { fuentes } from "./fuentes/index";
import { sincronizarGobpe } from "./fuentes/gobpe";
import { sincronizarServir, type Seccion } from "./fuentes/servir";
import { alertasUsuarios, cierresProximos, coincidenciasTodas, getonbrd, limpieza, telegram } from "./tareas-usuarios";

const sitio = () => ({
  url: (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  nombre: process.env.SITE_NAME ?? "ChambeaPE",
});

/** Escapa texto que viene de fuentes externas antes de meterlo en el HTML de un correo. */
const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Pide a la web que regenere portada, landings y las fichas indicadas. */
export async function revalidar(slugs: string[] = []) {
  const base = process.env.WEB_INTERNAL_URL ?? sitio().url;
  const token = process.env.REVALIDATE_TOKEN;
  if (!token) return console.warn("[revalidar] Falta REVALIDATE_TOKEN; se omite");
  try {
    const res = await fetch(`${base}/api/revalidar`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ slugs }),
      signal: AbortSignal.timeout(15_000),
    });
    console.log(`[revalidar] ${res.status} (${slugs.length} fichas)`);
  } catch (e) {
    console.warn("[revalidar] La web no respondió:", (e as Error).message);
  }
}

/**
 * Marca como vencidas las convocatorias con fecha de cierre pasada (hora de Lima).
 * Las de gob.pe sin cronograma legible vencen a los 20 días de publicadas (la difusión
 * obligatoria es de 10 días hábiles y la postulación suele cerrar poco después).
 */
export async function vencer() {
  const filas = await getDb()
    .update(convocatorias)
    .set({ estado: "vencida", actualizadoEn: new Date() })
    .where(
      and(
        eq(convocatorias.estado, "publicada"),
        or(
          lt(convocatorias.fechaCierre, hoyLima()),
          and(
            isNull(convocatorias.fechaCierre),
            sql`${convocatorias.fuenteUrl} like 'https://www.gob.pe/institucion/%'`,
            lt(convocatorias.fechaPublicacion, hoyLima(-20)),
          ),
        ),
      ),
    )
    .returning({ slug: convocatorias.slug });
  console.log(`[vencer] ${filas.length} convocatorias vencidas`);
  if (filas.length) await revalidar(filas.map((f) => f.slug));
  return filas.length;
}

/** Descarga todas las fuentes configuradas y guarda (sin duplicar). */
export async function ingesta() {
  const todas: string[] = [];
  for (const f of fuentes()) {
    try {
      const datos = await f.obtener();
      const r = await importarLote(datos);
      todas.push(...r.slugs);
      console.log(`[ingesta] ${f.nombre}: ${r.creadas} nuevas, ${r.actualizadas} actualizadas, ${r.errores.length} errores`);
      for (const e of r.errores.slice(0, 5)) console.warn(`  #${e.indice}: ${e.error}`);
    } catch (e) {
      console.error(`[ingesta] ${f.nombre} falló:`, (e as Error).message);
    }
  }
  if (!fuentes().length) console.log("[ingesta] No hay fuentes configuradas (FUENTES_JSON)");
  if (todas.length) await revalidar(todas);
  return todas.length;
}

/** Envía a cada suscriptor confirmado las convocatorias nuevas que coinciden con su alerta. */
export async function alertas() {
  const db = getDb();
  const { url, nombre } = sitio();
  const esLunes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Lima", weekday: "short" }).format(new Date()) === "Mon";
  const subs = await db
    .select()
    .from(suscriptores)
    .where(and(eq(suscriptores.confirmado, true), esLunes ? undefined : eq(suscriptores.frecuencia, "diaria")));

  // Muchos suscriptores comparten el mismo filtro: se consulta una vez por combinación.
  const cache = new Map<string, Awaited<ReturnType<typeof nuevas>>>();
  async function nuevas(regionId: number | null, carreraId: number | null, nivel: string | null, desde: Date) {
    return db
      .select({
        slug: convocatorias.slug,
        titulo: convocatorias.titulo,
        sueldo: convocatorias.sueldo,
        fechaCierre: convocatorias.fechaCierre,
        institucion: instituciones.nombre,
        region: regiones.nombre,
      })
      .from(convocatorias)
      .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
      .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
      .where(
        and(
          eq(convocatorias.estado, "publicada"),
          or(isNull(convocatorias.fechaCierre), gte(convocatorias.fechaCierre, hoyLima())),
          gt(convocatorias.creadoEn, desde),
          regionId ? eq(convocatorias.regionId, regionId) : undefined,
          nivel ? eq(convocatorias.nivel, nivel as keyof typeof NIVELES) : undefined,
          carreraId
            ? exists(
                db
                  .select({ x: sql`1` })
                  .from(convocatoriaCarreras)
                  .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
                  .where(and(eq(convocatoriaCarreras.convocatoriaId, convocatorias.id), eq(carreras.id, carreraId))),
              )
            : undefined,
        ),
      )
      .orderBy(sql`${convocatorias.fechaCierre} asc nulls last`)
      .limit(20);
  }

  let enviados = 0;
  for (const s of subs) {
    const dias = s.frecuencia === "semanal" ? 7 : 1;
    const desde = s.ultimoEnvio ?? new Date(Date.now() - dias * 864e5);
    const clave = `${s.regionId}|${s.carreraId}|${s.nivel}|${desde.toISOString().slice(0, 13)}`;
    if (!cache.has(clave)) cache.set(clave, await nuevas(s.regionId, s.carreraId, s.nivel, desde));
    const lista = cache.get(clave)!;
    if (!lista.length) continue;

    const items = lista
      .map(
        (c) =>
          `<li style="margin-bottom:12px"><a href="${url}/convocatoria/${encodeURIComponent(c.slug)}?utm_source=alerta&utm_medium=email" style="font-weight:600;color:#0f766e">${escapar(c.titulo)}</a><br><span style="color:#64748b">${escapar(c.institucion)} · ${escapar(c.region)}${c.sueldo ? ` · S/ ${c.sueldo.toLocaleString("es-PE")}` : ""}${c.fechaCierre ? ` · cierra ${c.fechaCierre}` : ""}</span></li>`,
      )
      .join("");
    try {
      await enviarEmail({
        para: s.email,
        asunto: `${lista.length} nueva${lista.length > 1 ? "s" : ""} convocatoria${lista.length > 1 ? "s" : ""} para ti – ${nombre}`,
        html: `<div style="font-family:system-ui,sans-serif;max-width:560px"><h2 style="color:#0f766e">Nuevas convocatorias</h2><ul style="padding-left:18px">${items}</ul><p><a href="${url}/trabajos?utm_source=alerta&utm_medium=email">Ver todas las convocatorias</a></p><p style="font-size:12px;color:#94a3b8">Recibes este correo porque creaste una alerta en ${nombre}. <a href="${url}/alertas/baja/${s.token}">Darme de baja</a></p></div>`,
      });
      await db.update(suscriptores).set({ ultimoEnvio: new Date() }).where(eq(suscriptores.id, s.id));
      enviados++;
    } catch (e) {
      console.error(`[alertas] Falló el envío a ${s.email}:`, (e as Error).message);
    }
  }
  console.log(`[alertas] ${enviados} correos enviados (${subs.length} suscriptores revisados)`);
  return enviados;
}

/**
 * Talento Perú (SERVIR), fuente oficial de convocatorias públicas.
 * - incremental: recorre desde lo más nuevo y se detiene tras 3 páginas sin novedades.
 * - completo: recorre todas las páginas y vuelve a descargar cada detalle (repaso semanal: corrige cambios).
 */
async function servir(modo: "incremental" | "completo") {
  const secciones: Seccion[] = ["empleo", "practicas"];
  const resumen: Record<string, unknown> = {};
  for (const seccion of secciones) {
    const r = await sincronizarServir({
      seccion,
      pararTrasPaginasSinNovedad: modo === "incremental" ? 3 : undefined,
      refrescar: modo === "completo",
      maxPaginas: Number(process.env.SERVIR_MAX_PAGINAS) || undefined,
      alGuardarPagina: (lote, pag, total) => {
        if (lote.creadas || pag % 25 === 0) console.log(`[servir:${seccion}] pág. ${pag}/${total}: +${lote.creadas} nuevas, ${lote.actualizadas} actualizadas`);
      },
    });
    console.log(
      `[servir:${seccion}] ${modo}: ${r.paginas} páginas, ${r.nuevas} nuevas, ${r.errores} errores, ${r.peticiones} peticiones${r.detenido ? ` — DETENIDO: ${r.detenido}` : ""}`,
    );
    if (r.slugs.length) await revalidar(r.slugs);
    resumen[seccion] = { paginas: r.paginas, nuevas: r.nuevas, actualizadas: r.actualizadas, errores: r.errores, peticiones: r.peticiones };
    if (r.detenido) resumen.detenido = `${seccion}: ${r.detenido}`;
  }
  return resumen;
}

export const servirIncremental = () => servir("incremental");
export const servirCompleto = () => servir("completo");

/** gob.pe: publicaciones recientes de convocatorias (con URL propia y bases en PDF). */
export async function gobpe(o: { sectores?: boolean } = {}) {
  const r = await sincronizarGobpe(o);
  const tag = o.sectores ? "gobpe:sectores" : "gobpe";
  console.log(
    `[${tag}] ${r.candidatas} candidatas, ${r.nuevas} nuevas, ${r.enlazadas} enlazadas a SERVIR, ${r.comunicados} comunicados registrados, ${r.errores} errores, ${r.peticiones} peticiones${r.detenido ? ` — DETENIDO: ${r.detenido}` : ""}`,
  );
  if (r.slugs.length) await revalidar(r.slugs);
  const { slugs: _slugs, ...resumen } = r;
  return resumen;
}

export const TAREAS = {
  vencer,
  ingesta,
  alertas,
  servir: servirIncremental,
  "servir-completo": servirCompleto,
  gobpe: () => gobpe(),
  "gobpe-sectores": () => gobpe({ sectores: true }),
  getonbrd: () => getonbrd(revalidar),
  "alertas-usuarios": alertasUsuarios,
  cierres: cierresProximos,
  coincidencias: coincidenciasTodas,
  telegram,
  limpieza,
} as const;
export type NombreTarea = keyof typeof TAREAS;
