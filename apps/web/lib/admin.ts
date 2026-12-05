import "server-only";
import { getDb, normalizar } from "@chambea/core";
import { carreras, convocatoriaCarreras, convocatorias, instituciones, regiones } from "@chambea/core/schema";
import { desc, eq, ilike, or, sql } from "drizzle-orm";

export async function listarAdmin(q: string | undefined, pagina: number) {
  const db = getDb();
  const n = normalizar(q);
  return db
    .select({
      id: convocatorias.id,
      slug: convocatorias.slug,
      titulo: convocatorias.titulo,
      estado: convocatorias.estado,
      fechaCierre: convocatorias.fechaCierre,
      clics: convocatorias.clicsSalida,
      institucion: instituciones.nombre,
      region: regiones.nombre,
      destacada: sql<boolean>`coalesce(${convocatorias.destacadoHasta} > now(), false)`,
    })
    .from(convocatorias)
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(n ? or(ilike(convocatorias.busqueda, `%${n}%`), eq(convocatorias.slug, q!)) : undefined)
    .orderBy(desc(convocatorias.id))
    .limit(50)
    .offset((pagina - 1) * 50);
}

export async function paraEditar(id: number) {
  const db = getDb();
  const [c] = await db
    .select({
      conv: convocatorias,
      institucion: instituciones.nombre,
      siglas: instituciones.siglas,
      region: regiones.slug,
    })
    .from(convocatorias)
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(eq(convocatorias.id, id));
  if (!c) return null;
  const cs = await db
    .select({ nombre: carreras.nombre })
    .from(convocatoriaCarreras)
    .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
    .where(eq(convocatoriaCarreras.convocatoriaId, id));
  return { ...c, carreras: cs.map((x) => x.nombre) };
}

export type ParaEditar = NonNullable<Awaited<ReturnType<typeof paraEditar>>>;
