import "server-only";
import { getDb, hoyLima } from "@chambea/core";
import { carreras, convocatoriaCarreras, convocatorias, instituciones, regiones } from "@chambea/core/schema";
import { and, count, desc, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";

/**
 * Job Market Analytics y Salary Intelligence. Todo se calcula sobre las convocatorias que
 * recopilamos (no es el mercado laboral completo del Perú): la página lo dice explícitamente.
 */

const vigente = () => and(eq(convocatorias.estado, "publicada"), or(isNull(convocatorias.fechaCierre), gte(convocatorias.fechaCierre, hoyLima())));

export async function analitica() {
  const db = getDb();
  const desde90 = hoyLima(-90);
  const [porCarrera, porRegion, porEntidad, porEmpresa, sueldos, semanas, [totales], porFuente] = await Promise.all([
    db
      .select({ nombre: carreras.nombre, slug: carreras.slug, n: count() })
      .from(convocatoriaCarreras)
      .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
      .innerJoin(convocatorias, eq(convocatorias.id, convocatoriaCarreras.convocatoriaId))
      .where(vigente())
      .groupBy(carreras.id)
      .orderBy(desc(count()))
      .limit(15),
    db
      .select({ nombre: regiones.nombre, slug: regiones.slug, n: count() })
      .from(convocatorias)
      .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
      .where(vigente())
      .groupBy(regiones.id)
      .orderBy(desc(count()))
      .limit(26),
    db
      .select({ nombre: instituciones.nombre, slug: instituciones.slug, n: count() })
      .from(convocatorias)
      .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
      .where(and(gte(convocatorias.fechaPublicacion, desde90), eq(instituciones.tipo, "publica")))
      .groupBy(instituciones.id)
      .orderBy(desc(count()))
      .limit(10),
    db
      .select({ nombre: instituciones.nombre, slug: instituciones.slug, n: count() })
      .from(convocatorias)
      .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
      .where(and(gte(convocatorias.fechaPublicacion, desde90), eq(instituciones.tipo, "privada")))
      .groupBy(instituciones.id)
      .orderBy(desc(count()))
      .limit(10),
    // Mediana (no promedio: los sueldos tienen colas largas) por carrera, últimos 90 días, con al menos 5 casos.
    db
      .select({
        nombre: carreras.nombre,
        mediana: sql<number>`percentile_cont(0.5) within group (order by ${convocatorias.sueldo})::int`,
        p25: sql<number>`percentile_cont(0.25) within group (order by ${convocatorias.sueldo})::int`,
        p75: sql<number>`percentile_cont(0.75) within group (order by ${convocatorias.sueldo})::int`,
        n: count(),
      })
      .from(convocatoriaCarreras)
      .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
      .innerJoin(convocatorias, eq(convocatorias.id, convocatoriaCarreras.convocatoriaId))
      .where(and(gte(convocatorias.fechaPublicacion, desde90), isNotNull(convocatorias.sueldo)))
      .groupBy(carreras.id)
      .having(sql`count(*) >= 5`)
      .orderBy(desc(sql`percentile_cont(0.5) within group (order by ${convocatorias.sueldo})`))
      .limit(15),
    db
      .select({ semana: sql<string>`to_char(date_trunc('week', ${convocatorias.fechaPublicacion}::timestamp), 'YYYY-MM-DD')`, n: count() })
      .from(convocatorias)
      .where(gte(convocatorias.fechaPublicacion, hoyLima(-7 * 12)))
      .groupBy(sql`1`)
      .orderBy(sql`1`),
    db
      .select({
        vigentes: sql<number>`count(*) filter (where ${vigente()})::int`,
        publicas: sql<number>`count(*) filter (where ${vigente()} and ${instituciones.tipo} = 'publica')::int`,
        privadas: sql<number>`count(*) filter (where ${vigente()} and ${instituciones.tipo} = 'privada')::int`,
        conSueldo: sql<number>`count(*) filter (where ${vigente()} and ${convocatorias.sueldo} is not null)::int`,
        medianaSueldo: sql<number | null>`(percentile_cont(0.5) within group (order by ${convocatorias.sueldo}) filter (where ${vigente()}))::int`,
      })
      .from(convocatorias)
      .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId)),
    db.select({ fuente: convocatorias.fuente, n: count() }).from(convocatorias).where(vigente()).groupBy(convocatorias.fuente).orderBy(desc(count())),
  ]);
  return { porCarrera, porRegion, porEntidad, porEmpresa, sueldos, semanas, totales, porFuente };
}
