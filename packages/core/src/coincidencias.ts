import { and, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { CARRERAS, type NivelClave } from "./catalogos";
import { calcularCompatibilidad, type OfertaMatch, type PerfilMatch, type ResultadoCompatibilidad } from "./compatibilidad";
import { getDb } from "./db";
import {
  carreras,
  coincidencias,
  convocatoriaCarreras,
  convocatorias,
  instituciones,
  perfilItems,
  perfiles,
  regiones,
  requisitos,
} from "./schema";
import { hoyLima, slugify } from "./texto";

/** Perfil del usuario en el formato del motor de compatibilidad. null si aún no tiene perfil. */
export async function perfilParaMatch(usuarioId: number): Promise<PerfilMatch | null> {
  const db = getDb();
  const [p] = await db.select().from(perfiles).where(eq(perfiles.usuarioId, usuarioId)).limit(1);
  if (!p) return null;
  const items = await db.select().from(perfilItems).where(eq(perfilItems.usuarioId, usuarioId));
  const idsCarreras = [...new Set([...p.carreraIds, ...items.map((i) => i.carreraId).filter((x): x is number => !!x)])];
  const slugsCarreras = idsCarreras.length
    ? (await db.select({ slug: carreras.slug }).from(carreras).where(inArray(carreras.id, idsCarreras))).map((c) => c.slug)
    : [];
  const slugsRegiones = p.regionIds.length
    ? (await db.select({ slug: regiones.slug }).from(regiones).where(inArray(regiones.id, p.regionIds))).map((r) => r.slug)
    : [];
  const texto = (tipo: string) => items.filter((i) => i.tipo === tipo).map((i) => [i.titulo, i.institucion].filter(Boolean).join(" - "));
  return {
    nivel: p.nivel,
    carreras: slugsCarreras,
    regiones: slugsRegiones,
    modalidades: p.modalidades,
    sectores: p.sectores,
    sueldoMin: p.sueldoMin,
    experienciaMeses: p.experienciaMeses,
    experienciaPublicaMeses: p.experienciaPublicaMeses,
    colegiado: p.colegiado,
    habilitado: p.habilitado,
    habilidades: p.habilidades,
    cursos: texto("curso"),
    certificaciones: texto("certificacion"),
  };
}

/** Datos de varias convocatorias en el formato del motor. */
export async function ofertasParaMatch(ids: number[]): Promise<Map<number, OfertaMatch>> {
  const db = getDb();
  const salida = new Map<number, OfertaMatch>();
  if (!ids.length) return salida;
  const filas = await db
    .select({
      id: convocatorias.id,
      nivel: convocatorias.nivel,
      modalidad: convocatorias.modalidad,
      sueldo: convocatorias.sueldo,
      regimen: convocatorias.regimen,
      regionSlug: regiones.slug,
      sector: instituciones.tipo,
    })
    .from(convocatorias)
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .where(inArray(convocatorias.id, ids));
  const cc = await db
    .select({ convocatoriaId: convocatoriaCarreras.convocatoriaId, slug: carreras.slug })
    .from(convocatoriaCarreras)
    .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
    .where(inArray(convocatoriaCarreras.convocatoriaId, ids));
  const reqs = await db.select().from(requisitos).where(inArray(requisitos.convocatoriaId, ids));
  const slugPorId = new Map((await db.select({ id: carreras.id, slug: carreras.slug }).from(carreras)).map((c) => [c.id, c.slug]));
  for (const f of filas) {
    salida.set(f.id, {
      nivel: f.nivel as NivelClave,
      carreras: cc.filter((c) => c.convocatoriaId === f.id).map((c) => c.slug),
      regionSlug: f.regionSlug,
      modalidad: f.modalidad,
      sector: f.sector,
      sueldo: f.sueldo,
      regimen: f.regimen,
      requisitos: reqs
        .filter((r) => r.convocatoriaId === f.id)
        .map((r) => ({
          tipo: r.tipo,
          obligatoriedad: r.obligatoriedad,
          texto: r.texto,
          meses: r.meses,
          nivel: r.nivel,
          carreras: r.carreraIds.map((id) => slugPorId.get(id)).filter((x): x is string => !!x),
          fragmento: r.fragmento,
          pagina: r.pagina,
          documentoUrl: r.documentoUrl,
        })),
    });
  }
  return salida;
}

/** Carreras de la misma área que las del perfil (para preseleccionar candidatas). */
function carrerasAfines(slugs: string[]): string[] {
  const areas = new Set(CARRERAS.filter((c) => slugs.includes(slugify(c.nombre))).map((c) => c.area));
  return CARRERAS.filter((c) => areas.has(c.area)).map((c) => slugify(c.nombre));
}

/**
 * Recalcula y guarda las coincidencias del usuario con las convocatorias vigentes.
 * Preselección barata en SQL (región/carrera afín) y luego el motor sobre ≤ `limite` candidatas.
 */
export async function recalcularCoincidencias(usuarioId: number, limite = 600) {
  const db = getDb();
  const perfil = await perfilParaMatch(usuarioId);
  if (!perfil) return [];
  const afines = carrerasAfines(perfil.carreras);
  const condiciones = [
    eq(convocatorias.estado, "publicada"),
    or(isNull(convocatorias.fechaCierre), gte(convocatorias.fechaCierre, hoyLima())),
  ];
  if (perfil.regiones.length) {
    condiciones.push(
      or(inArray(regiones.slug, [...perfil.regiones, "nacional"]), eq(convocatorias.modalidad, "remoto"))!,
    );
  }
  if (afines.length) {
    condiciones.push(
      sql`(exists (select 1 from ${convocatoriaCarreras} cc join ${carreras} c on c.id = cc.carrera_id
            where cc.convocatoria_id = ${convocatorias.id} and c.slug in ${afines})
          or not exists (select 1 from ${convocatoriaCarreras} cc2 where cc2.convocatoria_id = ${convocatorias.id}))`,
    );
  }
  const candidatas = await db
    .select({ id: convocatorias.id })
    .from(convocatorias)
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(and(...condiciones))
    .orderBy(sql`${convocatorias.fechaCierre} asc nulls last`)
    .limit(limite);
  const ofertas = await ofertasParaMatch(candidatas.map((c) => c.id));

  const resultados: { convocatoriaId: number; r: ResultadoCompatibilidad }[] = [];
  for (const [id, o] of ofertas) resultados.push({ convocatoriaId: id, r: calcularCompatibilidad(perfil, o) });

  await db.delete(coincidencias).where(eq(coincidencias.usuarioId, usuarioId));
  for (let i = 0; i < resultados.length; i += 200) {
    await db.insert(coincidencias).values(
      resultados.slice(i, i + 200).map(({ convocatoriaId, r }) => ({
        usuarioId,
        convocatoriaId,
        puntaje: r.puntaje,
        cumpleObligatorios: r.cumpleObligatorios,
        detalle: r.criterios,
      })),
    );
  }
  return resultados.sort((a, b) => b.r.puntaje - a.r.puntaje);
}

/** Compatibilidad de un usuario con una sola convocatoria (ficha). */
export async function compatibilidadCon(usuarioId: number, convocatoriaId: number): Promise<ResultadoCompatibilidad | null> {
  const perfil = await perfilParaMatch(usuarioId);
  if (!perfil) return null;
  const o = (await ofertasParaMatch([convocatoriaId])).get(convocatoriaId);
  return o ? calcularCompatibilidad(perfil, o) : null;
}
