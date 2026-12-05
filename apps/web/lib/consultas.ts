import "server-only";
import { getDb, hoyLima, normalizar, type NivelClave, type RegimenClave } from "@chambea/core";
import {
  cambios,
  carreras,
  convocatoriaCarreras,
  convocatorias,
  distritos,
  instituciones,
  provincias,
  regiones,
  requisitos,
} from "@chambea/core/schema";
import { and, asc, count, desc, eq, exists, getTableColumns, gte, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { cache } from "react";
import { POR_PAGINA } from "./site";

/** "relevancia" solo tiene sentido con texto de búsqueda (es el orden por defecto cuando hay `q`). */
export type Orden = "relevancia" | "cierre" | "recientes" | "sueldo";

export type Filtros = {
  q?: string;
  region?: string;
  carrera?: string;
  nivel?: NivelClave;
  regimen?: RegimenClave;
  sueldoMin?: number;
  institucionId?: number;
  /** Requiere `region` (los nombres de provincia solo son únicos dentro de su región) */
  provincia?: string;
  modalidad?: "presencial" | "hibrido" | "remoto";
  sector?: "publica" | "privada";
  /** Publicadas en los últimos N días */
  publicadoDias?: number;
  orden?: Orden;
  /** Búsqueda tolerante a errores de tipeo (pg_trgm). Se usa como segundo intento si no hubo resultados. */
  tolerante?: boolean;
  pagina?: number;
  porPagina?: number;
  /** false = incluye vencidas y borradores (admin) */
  soloVigentes?: boolean;
};

const vigente = () =>
  and(eq(convocatorias.estado, "publicada"), or(isNull(convocatorias.fechaCierre), gte(convocatorias.fechaCierre, hoyLima())));

const destacada = sql<boolean>`coalesce(${convocatorias.destacadoHasta} > now(), false)`;

const camposTarjeta = {
  id: convocatorias.id,
  slug: convocatorias.slug,
  titulo: convocatorias.titulo,
  sueldo: convocatorias.sueldo,
  vacantes: convocatorias.vacantes,
  regimen: convocatorias.regimen,
  nivel: convocatorias.nivel,
  modalidad: convocatorias.modalidad,
  estado: convocatorias.estado,
  fechaPublicacion: convocatorias.fechaPublicacion,
  fechaCierre: convocatorias.fechaCierre,
  resumen: convocatorias.resumen,
  destacada,
  institucion: instituciones.nombre,
  institucionSlug: instituciones.slug,
  institucionSiglas: instituciones.siglas,
  logoUrl: instituciones.logoUrl,
  region: regiones.nombre,
  regionSlug: regiones.slug,
};

export type Tarjeta = Awaited<ReturnType<typeof buscar>>["items"][number];

function condiciones(f: Filtros): SQL | undefined {
  const c: (SQL | undefined)[] = [];
  if (f.soloVigentes !== false) c.push(vigente());
  if (f.region) c.push(eq(regiones.slug, f.region));
  if (f.nivel) c.push(eq(convocatorias.nivel, f.nivel));
  if (f.regimen) c.push(eq(convocatorias.regimen, f.regimen));
  if (f.sueldoMin) c.push(gte(convocatorias.sueldo, f.sueldoMin));
  if (f.institucionId) c.push(eq(convocatorias.institucionId, f.institucionId));
  if (f.modalidad) c.push(eq(convocatorias.modalidad, f.modalidad));
  if (f.sector) c.push(eq(instituciones.tipo, f.sector));
  if (f.publicadoDias) c.push(gte(convocatorias.fechaPublicacion, hoyLima(-f.publicadoDias)));
  if (f.region && f.provincia) {
    c.push(sql`exists (select 1 from ${provincias} p where p.id = ${convocatorias.provinciaId} and p.slug = ${f.provincia})`);
  }
  if (f.carrera) {
    c.push(
      exists(
        getDb()
          .select({ x: sql`1` })
          .from(convocatoriaCarreras)
          .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
          .where(and(eq(convocatoriaCarreras.convocatoriaId, convocatorias.id), eq(carreras.slug, f.carrera))),
      ),
    );
  }
  const q = normalizar(f.q).slice(0, 80);
  if (q) c.push(f.tolerante ? coincideAproximado(q) : coincideTexto(q));
  return and(...c);
}

/** Título sin tildes ni mayúsculas, comparable con el texto normalizado de la búsqueda. */
const tituloNorm = sql`translate(lower(${convocatorias.titulo}), 'áéíóúü', 'aeiouu')`;

/** Palabras de 3+ letras: las más cortas ("a", "de", "ti") como prefijo coinciden con casi todo. */
const palabrasUtiles = (q: string) => q.split(" ").filter((p) => p.length >= 3);

/** Artículos y preposiciones de 2 letras: aparecen en todas las convocatorias, no filtran nada. */
const VACIAS = new Set(["de", "la", "el", "en", "un", "al", "lo", "se", "su", "es", "no", "si", "mi", "tu", "ya", "le", "me", "te", "ni", "ha"]);

/** Siglas de 2 letras ("TI", "RR HH"): se buscan como palabra completa. */
const siglas = (q: string) => q.split(" ").filter((p) => p.length === 2 && !VACIAS.has(p));

/**
 * Coincidencia de texto:
 * - Búsqueda de texto completo en español: entiende plurales y género ("abogados" → abogada/abogado).
 * - O bien, cada palabra como INICIO de palabra ("enferm" encuentra "enfermera"), no en medio de otra:
 *   antes "ti" encontraba "parTIcipar" y devolvía casi todo el listado.
 */
function coincideTexto(q: string): SQL {
  const fts = sql`${convocatorias.search} @@ plainto_tsquery('spanish', ${q})`;
  const largas = palabrasUtiles(q);
  // Siglas de 2 letras ("TI", "RR HH"): como palabra completa. Para el motor en español "ti" es
  // una palabra vacía y no encontraba nada; como prefijo, en cambio, encontraba casi todo.
  const cortas = siglas(q);
  if (!largas.length && !cortas.length) return fts;
  const condiciones = [
    ...largas.map((p) => sql`(' ' || ${convocatorias.busqueda}) like ${`% ${p}%`}`),
    ...cortas.map((p) => sql`(' ' || ${convocatorias.busqueda} || ' ') like ${`% ${p} %`}`),
  ];
  return or(fts, and(...condiciones))!;
}

/** Tolerante a errores ("enfermra" → enfermera): cada palabra se parece a alguna palabra del texto. */
function coincideAproximado(q: string): SQL {
  const palabras = palabrasUtiles(q);
  if (!palabras.length) return sql`false`;
  return and(...palabras.map((p) => sql`word_similarity(${p}, ${convocatorias.busqueda}) >= 0.6`))!;
}

/**
 * Relevancia: primero lo que dice el TÍTULO (el puesto), después lo que solo aparece en
 * requisitos o funciones. Sin esto, "contador" mostraba antes "Especialista en Patrimonio"
 * (que pide "contador" entre sus requisitos) que el puesto de Contador.
 */
function relevancia(q: string): SQL {
  const consulta = sql`plainto_tsquery('spanish', ${q})`;
  const palabras = [...palabrasUtiles(q), ...siglas(q)];
  const empiezaEn = (texto: SQL, p: string) =>
    p.length === 2 ? sql`(' ' || ${texto} || ' ') like ${`% ${p} %`}` : sql`(' ' || ${texto}) like ${`% ${p}%`}`;
  const puntos = (cond: SQL, n: number) => sql`case when ${cond} then ${sql.raw(String(n))} else 0 end`;
  const entidad = sql`translate(lower(${instituciones.nombre} || ' ' || coalesce(${instituciones.siglas}, '')), 'áéíóúü', 'aeiouu')`;

  const partes: SQL[] = [
    puntos(sql`to_tsvector('spanish', ${tituloNorm}) @@ ${consulta}`, 3), // el puesto contiene las palabras (con plurales/género)
    sql`ts_rank_cd(${convocatorias.search}, ${consulta}, 32)`, // desempate: densidad en todo el texto (0 a 1)
  ];
  if (palabras.length) {
    partes.push(
      puntos(empiezaEn(tituloNorm, q), 4), // la frase exacta en el título
      puntos(and(...palabras.map((p) => empiezaEn(tituloNorm, p)))!, 2), // todas las palabras en el título
      puntos(and(...palabras.map((p) => empiezaEn(entidad, p)))!, 1), // buscar "UGEL" o "Sunarp": cuenta, pero menos que el puesto
    );
  }
  return sql`(${sql.join(partes, sql` + `)})`;
}

export async function buscar(f: Filtros) {
  const db = getDb();
  const porPagina = f.porPagina ?? POR_PAGINA;
  const pagina = Math.max(1, f.pagina ?? 1);
  const where = condiciones(f);

  const qn = normalizar(f.q).slice(0, 80);
  const orden =
    f.orden === "relevancia" && qn
      ? [desc(destacada), sql`${relevancia(qn)} desc`, sql`${convocatorias.fechaCierre} asc nulls last`, desc(convocatorias.id)]
      : f.orden === "recientes"
      ? [desc(destacada), desc(convocatorias.fechaPublicacion), desc(convocatorias.id)]
      : f.orden === "sueldo"
        ? [desc(destacada), sql`${convocatorias.sueldo} desc nulls last`, desc(convocatorias.id)]
        : [desc(destacada), sql`${convocatorias.fechaCierre} asc nulls last`, desc(convocatorias.id)];

  const [items, [{ total }]] = await Promise.all([
    db
      .select(camposTarjeta)
      .from(convocatorias)
      .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
      .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
      .where(where)
      .orderBy(...orden)
      .limit(porPagina)
      .offset((pagina - 1) * porPagina),
    db
      .select({ total: count() })
      .from(convocatorias)
      .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
      .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
      .where(where),
  ]);
  return { items, total, pagina, paginas: Math.max(1, Math.ceil(total / porPagina)) };
}

export const getConvocatoria = cache(async (slug: string) => {
  const db = getDb();
  const [c] = await db
    .select({
      ...camposTarjeta,
      codigoProceso: convocatorias.codigoProceso,
      ubicacion: convocatorias.ubicacion,
      fuenteUrl: convocatorias.fuenteUrl,
      requisitos: convocatorias.requisitos,
      funciones: convocatorias.funciones,
      documentos: convocatorias.documentos,
      etapas: convocatorias.etapas,
      regionId: convocatorias.regionId,
      institucionId: convocatorias.institucionId,
      institucionWeb: instituciones.web,
      institucionTipo: instituciones.tipo,
      institucionVerificada: instituciones.verificada,
      institucionRuc: instituciones.ruc,
      fuente: convocatorias.fuente,
      provincia: provincias.nombre,
      distrito: distritos.nombre,
      actualizadoEn: convocatorias.actualizadoEn,
    })
    .from(convocatorias)
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .leftJoin(provincias, eq(provincias.id, convocatorias.provinciaId))
    .leftJoin(distritos, eq(distritos.id, convocatorias.distritoId))
    .where(and(eq(convocatorias.slug, slug), ne(convocatorias.estado, "borrador")))
    .limit(1);
  if (!c) return null;
  const carrerasDe = await db
    .select({ nombre: carreras.nombre, slug: carreras.slug })
    .from(convocatoriaCarreras)
    .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
    .where(eq(convocatoriaCarreras.convocatoriaId, c.id));
  return { ...c, carreras: carrerasDe };
});

export type Ficha = NonNullable<Awaited<ReturnType<typeof getConvocatoria>>>;

/** Misma región o mismas carreras, vigentes. Alimenta la navegación interna (más páginas por visita). */
export async function similares(c: Ficha, limite = 6) {
  const db = getDb();
  const slugsCarreras = c.carreras.map((x) => x.slug);
  const porCarrera = slugsCarreras.length
    ? exists(
        db
          .select({ x: sql`1` })
          .from(convocatoriaCarreras)
          .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
          .where(and(eq(convocatoriaCarreras.convocatoriaId, convocatorias.id), inArray(carreras.slug, slugsCarreras))),
      )
    : undefined;
  return db
    .select(camposTarjeta)
    .from(convocatorias)
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(and(vigente(), ne(convocatorias.id, c.id), or(eq(convocatorias.regionId, c.regionId), porCarrera)))
    .orderBy(
      desc(sql`(${convocatorias.regionId} = ${c.regionId})`),
      sql`${convocatorias.fechaCierre} asc nulls last`,
    )
    .limit(limite);
}

export const getRegiones = cache(async () => {
  const db = getDb();
  return db
    .select({
      id: regiones.id,
      nombre: regiones.nombre,
      slug: regiones.slug,
      total: sql<number>`count(${convocatorias.id})::int`,
    })
    .from(regiones)
    .leftJoin(
      convocatorias,
      and(
        eq(convocatorias.regionId, regiones.id),
        eq(convocatorias.estado, "publicada"),
        or(isNull(convocatorias.fechaCierre), gte(convocatorias.fechaCierre, hoyLima())),
      ),
    )
    .groupBy(regiones.id)
    .orderBy(asc(regiones.orden));
});

export const getRegion = cache(async (slug: string) => {
  const [r] = await getDb().select().from(regiones).where(eq(regiones.slug, slug)).limit(1);
  return r ?? null;
});

export const getCarreras = cache(async () =>
  getDb().select({ id: carreras.id, nombre: carreras.nombre, slug: carreras.slug }).from(carreras).orderBy(asc(carreras.nombre)),
);

export const getCarrera = cache(async (slug: string) => {
  const [c] = await getDb().select().from(carreras).where(eq(carreras.slug, slug)).limit(1);
  return c ?? null;
});

export const getInstitucion = cache(async (slug: string) => {
  const [i] = await getDb()
    .select({ ...getTableColumns(instituciones), region: regiones.nombre, regionSlug: regiones.slug })
    .from(instituciones)
    .leftJoin(regiones, eq(regiones.id, instituciones.regionId))
    .where(eq(instituciones.slug, slug))
    .limit(1);
  return i ?? null;
});

export async function estadisticas() {
  const db = getDb();
  const hoy = hoyLima();
  const [[v], [h], [i]] = await Promise.all([
    db.select({ n: count() }).from(convocatorias).where(vigente()),
    db.select({ n: count() }).from(convocatorias).where(and(eq(convocatorias.estado, "publicada"), eq(convocatorias.fechaCierre, hoy))),
    db
      .select({ n: sql<number>`count(distinct ${convocatorias.institucionId})::int` })
      .from(convocatorias)
      .where(vigente()),
  ]);
  return { vigentes: v.n, cierranHoy: h.n, instituciones: i.n };
}

/** Datos para escribir una introducción única por landing (evita páginas "delgadas"). */
export async function resumenLanding(f: Pick<Filtros, "region" | "carrera" | "regimen" | "nivel">) {
  const db = getDb();
  const where = condiciones({ ...f, soloVigentes: true });
  const base = db
    .select({
      total: count(),
      sueldoProm: sql<number | null>`round(avg(${convocatorias.sueldo}))::int`,
      sueldoMax: sql<number | null>`max(${convocatorias.sueldo})`,
      cierranSemana: sql<number>`count(*) filter (where ${convocatorias.fechaCierre} <= ${hoyLima(7)})::int`,
    })
    .from(convocatorias)
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(where);
  const topInst = db
    .select({ nombre: instituciones.nombre, slug: instituciones.slug, n: count() })
    .from(convocatorias)
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(where)
    .groupBy(instituciones.id)
    .orderBy(desc(count()))
    .limit(5);
  const [[r], inst] = await Promise.all([base, topInst]);
  return { ...r, instituciones: inst };
}

/** Carreras con convocatorias vigentes en una región: enlaces internos a las landings región × carrera. */
export async function carrerasEnRegion(regionSlug: string) {
  const db = getDb();
  return db
    .select({ nombre: carreras.nombre, slug: carreras.slug, n: count() })
    .from(convocatoriaCarreras)
    .innerJoin(carreras, eq(carreras.id, convocatoriaCarreras.carreraId))
    .innerJoin(convocatorias, eq(convocatorias.id, convocatoriaCarreras.convocatoriaId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(and(vigente(), eq(regiones.slug, regionSlug)))
    .groupBy(carreras.id)
    .orderBy(desc(count()))
    .limit(30);
}

export async function slugsVigentes(desde = 0, limite = 10000) {
  return getDb()
    .select({ slug: convocatorias.slug, actualizadoEn: convocatorias.actualizadoEn })
    .from(convocatorias)
    .where(vigente())
    .orderBy(asc(convocatorias.id))
    .limit(limite)
    .offset(desde);
}

export async function totalVigentes() {
  const [{ n }] = await getDb().select({ n: count() }).from(convocatorias).where(vigente());
  return n;
}

export async function institucionesActivas() {
  return getDb()
    .selectDistinct({ slug: instituciones.slug })
    .from(instituciones)
    .innerJoin(convocatorias, eq(convocatorias.institucionId, instituciones.id))
    .where(vigente());
}

export async function registrarClic(id: number) {
  const [c] = await getDb()
    .update(convocatorias)
    .set({ clicsSalida: sql`${convocatorias.clicsSalida} + 1` })
    .where(and(eq(convocatorias.id, id), ne(convocatorias.estado, "borrador")))
    .returning({ url: convocatorias.fuenteUrl });
  return c?.url ?? null;
}


/** Requisitos estructurados con su evidencia (fragmento, documento y página). */
export const getRequisitos = cache(async (convocatoriaId: number) =>
  getDb().select().from(requisitos).where(eq(requisitos.convocatoriaId, convocatoriaId)).orderBy(asc(requisitos.id)),
);

/** Historial de cambios y comunicados de una convocatoria, del más reciente al más antiguo. */
export const getCambios = cache(async (convocatoriaId: number) =>
  getDb().select().from(cambios).where(eq(cambios.convocatoriaId, convocatoriaId)).orderBy(desc(cambios.detectadoEn)).limit(30),
);

/** Provincias de una región que tienen convocatorias vigentes (filtro del buscador). */
export const getProvincias = cache(async (regionSlug: string) =>
  getDb()
    .select({ slug: provincias.slug, nombre: provincias.nombre, total: count(convocatorias.id) })
    .from(provincias)
    .innerJoin(regiones, eq(regiones.id, provincias.regionId))
    .innerJoin(convocatorias, and(eq(convocatorias.provinciaId, provincias.id), vigente()))
    .where(eq(regiones.slug, regionSlug))
    .groupBy(provincias.id)
    .orderBy(asc(provincias.nombre)),
);
