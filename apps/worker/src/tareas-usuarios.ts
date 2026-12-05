import { calcularCompatibilidad, getDb, hoyLima, normalizar, type NivelClave } from "@chambea/core";
import { ofertasParaMatch, perfilParaMatch, recalcularCoincidencias } from "@chambea/core/coincidencias";
import { enviarEmail } from "@chambea/core/email";
import {
  accesos,
  alertas as alertasTabla,
  carreras,
  convocatoriaCarreras,
  convocatorias,
  instituciones,
  perfiles,
  provincias,
  regiones,
  seguimientos,
  sesiones,
  usuarios,
} from "@chambea/core/schema";
import { enviarTelegram, vincularTelegram } from "@chambea/core/telegram";
import { and, eq, exists, gt, gte, isNull, lte, or, sql } from "drizzle-orm";
import { sincronizarGetonbrd } from "./fuentes/getonbrd";

/**
 * Tareas de la Fase 2–4: fuente privada (Get on Board), alertas avanzadas con compatibilidad,
 * avisos urgentes de cierre, Telegram y recálculo de coincidencias.
 */

const sitio = () => ({ url: (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "") });
const fmtFecha = (f: string | null) => (f ? f.split("-").reverse().join("/") : "sin fecha");

/** Get on Board (API pública oficial): ofertas privadas de Perú. */
export async function getonbrd(revalidar: (slugs: string[]) => Promise<void>) {
  const r = await sincronizarGetonbrd();
  console.log(
    `[getonbrd] ${r.vistas} ofertas de Perú, ${r.nuevas} nuevas, ${r.actualizadas} actualizadas, ${r.enlazadas} enlazadas a otra fuente, ${r.cerradas} cerradas${r.detenido ? ` — DETENIDO: ${r.detenido}` : ""}`,
  );
  if (r.slugs.length) await revalidar(r.slugs);
  const { slugs: _s, ...resumen } = r;
  return resumen;
}

type Item = { titulo: string; url: string; detalle: string };
const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function notificar(u: { email: string; telegramChatId: string | null }, canal: string, asunto: string, items: Item[]) {
  if (canal === "telegram" && u.telegramChatId) {
    const html = `<b>${escapar(asunto)}</b>\n\n${items.map((i) => `• <a href="${i.url}">${escapar(i.titulo)}</a>\n  ${escapar(i.detalle)}`).join("\n\n")}`;
    await enviarTelegram(u.telegramChatId, html.slice(0, 3900));
    return;
  }
  const { url } = sitio();
  await enviarEmail({
    para: u.email,
    asunto,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px"><h2 style="color:#0f766e">${escapar(asunto)}</h2><ul style="padding-left:18px">${items
      .map(
        (i) =>
          `<li style="margin-bottom:12px"><a href="${i.url}" style="font-weight:600;color:#0f766e">${escapar(i.titulo)}</a><br><span style="color:#64748b">${escapar(i.detalle)}</span></li>`,
      )
      .join("")}</ul><p style="font-size:12px;color:#94a3b8">Gestiona tus alertas en <a href="${url}/perfil">${url}/perfil</a>.</p></div>`,
  });
}

/**
 * Alertas avanzadas: filtros (carrera, región, provincia, régimen, sector, modalidad, nivel,
 * sueldo, palabras clave) + compatibilidad mínima con el perfil del usuario.
 * Ej.: "CAS de Ingeniería de Sistemas en Arequipa, desde S/ 3,000 y compatibilidad ≥ 80 %".
 */
export async function alertasUsuarios() {
  const db = getDb();
  const { url } = sitio();
  const lista = await db
    .select({ a: alertasTabla, email: usuarios.email, telegramChatId: usuarios.telegramChatId })
    .from(alertasTabla)
    .innerJoin(usuarios, eq(usuarios.id, alertasTabla.usuarioId))
    .where(eq(alertasTabla.activa, true));
  let enviadas = 0;
  for (const { a, email, telegramChatId } of lista) {
    const f = a.filtros;
    const desde = a.ultimoEnvio ?? new Date(Date.now() - 864e5);
    const condiciones = [
      eq(convocatorias.estado, "publicada"),
      or(isNull(convocatorias.fechaCierre), gte(convocatorias.fechaCierre, hoyLima())),
      gt(convocatorias.creadoEn, desde),
      f.region ? eq(regiones.slug, f.region) : undefined,
      f.provincia ? eq(provincias.slug, f.provincia) : undefined,
      f.regimen ? sql`${convocatorias.regimen} = ${f.regimen}` : undefined,
      f.sector ? eq(instituciones.tipo, f.sector) : undefined,
      f.modalidad ? sql`${convocatorias.modalidad} = ${f.modalidad}` : undefined,
      f.nivel ? eq(convocatorias.nivel, f.nivel as NivelClave) : undefined,
      f.sueldoMin ? gte(convocatorias.sueldo, f.sueldoMin) : undefined,
      f.carrera
        ? exists(
            db
              .select({ x: sql`1` })
              .from(convocatoriaCarreras)
              .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
              .where(and(eq(convocatoriaCarreras.convocatoriaId, convocatorias.id), eq(carreras.slug, f.carrera))),
          )
        : undefined,
      ...(f.palabras ?? []).map((p) => sql`${convocatorias.busqueda} like ${"%" + normalizar(p) + "%"}`),
    ];
    const nuevas = await db
      .select({
        id: convocatorias.id,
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
      .leftJoin(provincias, eq(provincias.id, convocatorias.provinciaId))
      .where(and(...condiciones))
      .orderBy(sql`${convocatorias.fechaCierre} asc nulls last`)
      .limit(60);

    let items = nuevas.map((c) => ({ ...c, puntaje: null as number | null }));
    if (f.compatibilidadMin) {
      const perfil = await perfilParaMatch(a.usuarioId);
      if (!perfil) continue;
      const ofertas = await ofertasParaMatch(nuevas.map((c) => c.id));
      items = items
        .map((c) => ({ ...c, puntaje: ofertas.has(c.id) ? calcularCompatibilidad(perfil, ofertas.get(c.id)!).puntaje : 0 }))
        .filter((c) => (c.puntaje ?? 0) >= f.compatibilidadMin!)
        .sort((x, y) => (y.puntaje ?? 0) - (x.puntaje ?? 0));
    }
    if (!items.length) continue;
    try {
      await notificar(
        { email, telegramChatId },
        a.canal,
        `${items.length} convocatoria${items.length > 1 ? "s" : ""} para tu alerta «${a.nombre}»`,
        items.slice(0, 15).map((c) => ({
          titulo: c.titulo,
          url: `${url}/convocatoria/${c.slug}?utm_source=alerta&utm_medium=${a.canal}`,
          detalle: [
            c.institucion,
            c.region,
            c.sueldo ? `S/ ${c.sueldo.toLocaleString("es-PE")}` : null,
            `cierra ${fmtFecha(c.fechaCierre)}`,
            c.puntaje != null ? `compatibilidad ${c.puntaje} %` : null,
          ]
            .filter(Boolean)
            .join(" · "),
        })),
      );
      await db.update(alertasTabla).set({ ultimoEnvio: new Date() }).where(eq(alertasTabla.id, a.id));
      enviadas++;
    } catch (e) {
      console.error(`[alertas-usuarios] Falló la alerta ${a.id}:`, (e as Error).message);
    }
  }
  console.log(`[alertas-usuarios] ${enviadas} alertas enviadas (${lista.length} activas)`);
  return { enviadas, activas: lista.length };
}

/** Alerta urgente: convocatorias guardadas que cierran hoy, mañana o pasado mañana. */
export async function cierresProximos() {
  const db = getDb();
  const { url } = sitio();
  const filas = await db
    .select({
      usuarioId: seguimientos.usuarioId,
      convocatoriaId: seguimientos.convocatoriaId,
      email: usuarios.email,
      telegramChatId: usuarios.telegramChatId,
      titulo: convocatorias.titulo,
      slug: convocatorias.slug,
      fechaCierre: convocatorias.fechaCierre,
      institucion: instituciones.nombre,
    })
    .from(seguimientos)
    .innerJoin(usuarios, eq(usuarios.id, seguimientos.usuarioId))
    .innerJoin(convocatorias, eq(convocatorias.id, seguimientos.convocatoriaId))
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .where(
      and(
        eq(seguimientos.estado, "guardada"),
        isNull(seguimientos.avisoCierreEn),
        eq(convocatorias.estado, "publicada"),
        gte(convocatorias.fechaCierre, hoyLima()),
        lte(convocatorias.fechaCierre, hoyLima(2)),
      ),
    );
  const porUsuario = new Map<number, typeof filas>();
  for (const f of filas) porUsuario.set(f.usuarioId, [...(porUsuario.get(f.usuarioId) ?? []), f]);
  for (const fs of porUsuario.values()) {
    const u = fs[0];
    try {
      await notificar(
        u,
        u.telegramChatId ? "telegram" : "email",
        `⏰ ${fs.length} convocatoria${fs.length > 1 ? "s que guardaste cierran" : " que guardaste cierra"} pronto`,
        fs.map((f) => ({ titulo: f.titulo, url: `${url}/convocatoria/${f.slug}`, detalle: `${f.institucion} · cierra ${fmtFecha(f.fechaCierre)}` })),
      );
      for (const f of fs) {
        await db
          .update(seguimientos)
          .set({ avisoCierreEn: new Date() })
          .where(and(eq(seguimientos.usuarioId, f.usuarioId), eq(seguimientos.convocatoriaId, f.convocatoriaId)));
      }
    } catch (e) {
      console.error(`[cierres] Falló el aviso a un usuario:`, (e as Error).message);
    }
  }
  console.log(`[cierres] ${porUsuario.size} usuarios avisados`);
  return { usuarios: porUsuario.size };
}

/** Recalcula las coincidencias de todos los usuarios con perfil (después de las ingestas). */
export async function coincidenciasTodas() {
  const ids = await getDb().select({ id: perfiles.usuarioId }).from(perfiles);
  for (const { id } of ids) await recalcularCoincidencias(id);
  console.log(`[coincidencias] ${ids.length} perfiles recalculados`);
  return { perfiles: ids.length };
}

export async function telegram() {
  const n = await vincularTelegram();
  if (n) console.log(`[telegram] ${n} chats vinculados`);
  return { vinculados: n };
}

/** Retención (Ley 29733): borra cuentas sin uso por 24 meses, y sesiones y enlaces de acceso vencidos. */
export async function limpieza() {
  const db = getDb();
  const limite = new Date(Date.now() - 730 * 864e5);
  const borradas = await db
    .delete(usuarios)
    .where(sql`coalesce(${usuarios.ultimoAcceso}, ${usuarios.creadoEn}) < ${limite}`)
    .returning({ id: usuarios.id });
  await db.delete(sesiones).where(lte(sesiones.expira, new Date()));
  await db.delete(accesos).where(lte(accesos.expira, new Date()));
  console.log(`[limpieza] ${borradas.length} cuentas inactivas eliminadas`);
  return { cuentasEliminadas: borradas.length };
}
