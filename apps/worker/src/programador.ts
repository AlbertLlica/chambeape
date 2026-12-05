import { getDb } from "@chambea/core";
import { ejecuciones } from "@chambea/core/schema";
import { eq } from "drizzle-orm";
import cron from "node-cron";
import { TAREAS, type NombreTarea } from "./tareas";

// Evita que una ejecución larga se solape con la siguiente.
const enCurso = new Set<NombreTarea>();

/** Ejecuta una tarea y deja constancia en `ejecuciones` (panel /admin/fuentes). */
export async function correr(nombre: NombreTarea) {
  if (enCurso.has(nombre)) return console.warn(`[${nombre}] sigue en curso; se omite este turno`);
  enCurso.add(nombre);
  const t = Date.now();
  const silenciosa = nombre === "telegram"; // cada 2 min: no llena la bitácora
  let id: number | null = null;
  try {
    if (!silenciosa) [{ id }] = await getDb().insert(ejecuciones).values({ tarea: nombre }).returning({ id: ejecuciones.id });
    const r = await TAREAS[nombre]();
    const resumen = r && typeof r === "object" ? (r as Record<string, unknown>) : { resultado: r ?? null };
    const detenido = typeof resumen.detenido === "string" ? resumen.detenido : null;
    if (id) {
      await getDb()
        .update(ejecuciones)
        .set({ fin: new Date(), estado: detenido ? "detenido" : "ok", resumen, error: detenido })
        .where(eq(ejecuciones.id, id));
    }
  } catch (e) {
    console.error(`[${nombre}] error:`, e);
    if (id) {
      await getDb()
        .update(ejecuciones)
        .set({ fin: new Date(), estado: "error", error: (e as Error).message?.slice(0, 2000) })
        .where(eq(ejecuciones.id, id))
        .catch(() => {});
    }
  } finally {
    enCurso.delete(nombre);
    if (!silenciosa) console.log(`[${nombre}] ${((Date.now() - t) / 1000).toFixed(1)}s`);
  }
}

const g = globalThis as unknown as { __chambeaProgramador?: boolean };

/**
 * Programa las tareas periódicas. Se usa desde el proceso worker (producción) o
 * dentro del servidor de Next en desarrollo (WORKER_EN_WEB=1), para compartir la
 * misma instancia de PGlite. Idempotente: llamarlo dos veces no duplica los cron.
 */
export async function iniciarProgramador() {
  if (g.__chambeaProgramador) return;
  g.__chambeaProgramador = true;

  const zona = { timezone: "America/Lima" };
  cron.schedule("5 0 * * *", () => correr("vencer"), zona); // 00:05: cierra las del día anterior
  cron.schedule("0 */3 * * *", () => correr("ingesta"), zona); // cada 3 horas: feeds JSON propios
  cron.schedule("20 6-22/2 * * *", () => correr("servir"), zona); // Talento Perú: cada 2 h de 6:20 a 22:20
  cron.schedule("30 2 * * 0", () => correr("servir-completo"), zona); // repaso completo los domingos 2:30 a. m.
  cron.schedule("45 6-23 * * *", () => correr("gobpe"), zona); // gob.pe: cada hora (solo se lee la 1.ª página de cada búsqueda)
  cron.schedule("15 7,13,19 * * *", () => correr("gobpe-sectores"), zona); // gob.pe: hospitales, DIRESA/DIRIS, INGEMMET, OEFA… (3 veces al día)
  cron.schedule("10 5,11,17,23 * * *", () => correr("getonbrd"), zona); // Get on Board: 4 veces al día
  cron.schedule("30 5 * * *", () => correr("coincidencias"), zona); // recalcula compatibilidades antes de las alertas
  cron.schedule("0 7 * * *", () => correr("alertas"), zona); // 7:00 a. m., alertas simples por correo
  cron.schedule("5 7,13,19 * * *", () => correr("alertas-usuarios"), zona); // alertas avanzadas (3 veces al día)
  cron.schedule("0 8 * * *", () => correr("cierres"), zona); // urgentes: guardadas que cierran en ≤ 2 días
  cron.schedule("15 3 * * 1", () => correr("limpieza"), zona); // lunes 3:15: retención de datos personales
  if (process.env.TELEGRAM_BOT_TOKEN) cron.schedule("*/2 * * * *", () => correr("telegram"), zona); // vincula chats

  console.log("Worker iniciado (zona America/Lima)");
  await correr("vencer");
  // Al arrancar trae lo nuevo de Talento Perú (con la BD vacía, esto es la carga inicial completa).
  void correr("servir");
  // En serie: así gob.pe nunca recibe dos tandas de peticiones a la vez.
  void correr("gobpe").then(() => correr("gobpe-sectores"));
  void correr("getonbrd");
}
