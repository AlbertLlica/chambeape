import { createHash } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { CARRERAS, carreraSlug, inferirNivel, inferirRegimen, slugRegion } from "./catalogos";
import { getDb } from "./db";
import { carrerasEn, extraerRequisitos, type SegmentoFuente } from "./requisitos";
import { cambios, carreras, convocatoriaCarreras, convocatorias, distritos, instituciones, provincias, regiones, requisitos } from "./schema";
import { contieneTermino, hoyLima, normalizar, slugify } from "./texto";
import { ubicarEnRegion } from "./ubigeo";

/** Solo http(s): una URL "javascript:" o "data:" en un enlace o en /ir/[id] sería XSS u open redirect. */
const urlWeb = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine((u) => /^https?:\/\//i.test(u), "La URL debe empezar con http:// o https://");

const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha YYYY-MM-DD")
  .nullish();

/** Formato común de entrada: admin, importación JSON y fuentes del worker. */
export const ConvocatoriaEntrada = z.object({
  titulo: z.string().trim().min(3),
  institucion: z.string().trim().min(2),
  siglas: z.string().trim().nullish(),
  institucionTipo: z.enum(["publica", "privada"]).nullish(),
  region: z.string().trim().nullish(),
  ubicacion: z.string().trim().nullish(),
  regimen: z.enum(["cas", "d276", "d728", "practicas", "privado", "otro"]).nullish(),
  nivel: z
    .enum(["secundaria", "tecnico", "estudiante", "egresado", "bachiller", "titulado", "maestria", "sin_requisito"])
    .nullish(),
  modalidad: z.enum(["presencial", "remoto", "hibrido"]).nullish(),
  codigoProceso: z.string().trim().nullish(),
  sueldo: z.coerce.number().int().positive().max(100000).nullish(),
  vacantes: z.coerce.number().int().positive().max(10000).nullish(),
  fechaPublicacion: fecha,
  fechaCierre: fecha,
  fuenteUrl: urlWeb,
  resumen: z.string().trim().nullish(),
  requisitos: z.array(z.string().trim().min(1)).nullish(),
  funciones: z.array(z.string().trim().min(1)).nullish(),
  documentos: z.array(z.object({ titulo: z.string().min(1), url: urlWeb })).nullish(),
  etapas: z.array(z.object({ nombre: z.string().min(1), fecha: fecha })).nullish(),
  carreras: z.array(z.string()).nullish(),
  estado: z.enum(["borrador", "publicada", "vencida", "cancelada"]).nullish(),
  /** Identificador estable en la fuente (p. ej. "servir:...") — si viene, define la huella anti-duplicados */
  idExterno: z.string().trim().min(3).nullish(),
  destacadoHasta: z.string().nullish(),
  /** Origen de los datos (servir, gobpe, getonbrd, admin, json…) */
  fuente: z.string().trim().max(30).nullish(),
  /** Texto adicional con su procedencia (p. ej. páginas del PDF de las bases) para extraer requisitos con evidencia */
  segmentos: z
    .array(
      z.object({
        texto: z.string(),
        origen: z.enum(["detalle_html", "pdf", "manual"]),
        documentoUrl: urlWeb.nullish(),
        pagina: z.number().int().positive().nullish(),
      }),
    )
    .nullish(),
});
export type ConvocatoriaEntrada = z.input<typeof ConvocatoriaEntrada>;

/** Convocatorias vigentes que citan esta URL entre sus documentos (p. ej. la sección de una fuente). */
export async function contarVigentesConDocumento(url: string): Promise<number> {
  const [{ n }] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(convocatorias)
    .where(sql`${convocatorias.estado} = 'publicada' and ${convocatorias.documentos}::text like ${"%" + url + "%"}`);
  return n;
}

export type ResultadoGuardado = { id: number; slug: string; creado: boolean };

/** URLs que no llevan a la oferta concreta (p. ej. la lista general de Talento Perú). */
export const esUrlGenerica = (u: string) => /app\.servir\.gob\.pe\/DifusionOfertasExterno/i.test(u);

/**
 * "CAS N° 014-2026-GRC" → "14-2026" (número y año del proceso), o null.
 * Sin año ("D.LEG 1057 - DETERMINADO-012", como lo guarda SERVIR) usa `anio`.
 */
export function numeroProceso(texto: string | null | undefined, anio?: string | number | null): string | null {
  const t = texto?.split(" · ")[0];
  const m = t?.match(/(?:^|[^\d.])0*(\d{1,4})\s*-\s*(20\d{2})(?!\d)/);
  if (m) return `${m[1]}-${m[2]}`;
  const suelto = anio ? t?.match(/(?:-|\bn\.?\s*[°º])\s*0*(\d{1,4})\s*$/i) : null;
  return suelto ? `${suelto[1]}-${anio}` : null;
}

const VACIAS = new Set("de del la las los el y e en para".split(" "));
const tokens = (s: string) => new Set(normalizar(s).split(/\s+/).filter((t) => t.length > 1 && !VACIAS.has(t)));

/** "Gobierno Regional del Callao" ≈ "Gobierno Regional Callao" */
export function mismaInstitucion(a: string, b: string): boolean {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return false;
  const comunes = [...ta].filter((t) => tb.has(t)).length;
  return comunes / Math.min(ta.size, tb.size) >= 0.8 && comunes / Math.max(ta.size, tb.size) >= 0.5;
}

/**
 * Busca una convocatoria vigente de la misma entidad y con el mismo número de proceso,
 * venida de otra fuente (SERVIR y gob.pe suelen publicar la misma convocatoria).
 */
export async function buscarDuplicados(institucion: string, numero: string | null, practicas: boolean) {
  if (!numero) return [];
  const [n] = numero.split("-");
  const patron = `(^|[^0-9.])0*${n}([^0-9]|$)`;
  const filas = await getDb()
    .select({
      id: convocatorias.id,
      slug: convocatorias.slug,
      fuenteUrl: convocatorias.fuenteUrl,
      documentos: convocatorias.documentos,
      codigoProceso: convocatorias.codigoProceso,
      titulo: convocatorias.titulo,
      regimen: convocatorias.regimen,
      fechaPublicacion: convocatorias.fechaPublicacion,
      institucion: instituciones.nombre,
    })
    .from(convocatorias)
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .where(sql`${convocatorias.estado} = 'publicada' and (coalesce(${convocatorias.codigoProceso}, '') || ' ' || ${convocatorias.titulo}) ~* ${patron}`)
    .limit(200);
  // Mismo número, misma entidad y mismo tipo: el CAS 012 y las Prácticas 012 de una entidad son procesos distintos.
  return filas.filter((f) => {
    const anio = f.fechaPublicacion?.slice(0, 4);
    return (
      (f.regimen === "practicas") === practicas &&
      (numeroProceso(f.codigoProceso, anio) === numero || numeroProceso(f.titulo) === numero) &&
      mismaInstitucion(f.institucion, institucion)
    );
  });
}

/** Devuelve cuáles de estas URLs ya están guardadas (como fuente o como documento). */
export async function urlsExistentes(urls: string[]): Promise<Set<string>> {
  const r = new Set<string>();
  for (const u of urls) {
    const [{ n }] = await getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(convocatorias)
      .where(sql`${convocatorias.fuenteUrl} = ${u} or ${convocatorias.documentos}::text like ${"%" + u + "%"}`);
    if (n) r.add(u);
  }
  return r;
}

type Documento = { titulo: string; url: string };
type Fuentes = { fuenteUrl: string; documentos: Documento[] };

/** Une los documentos sin repetir URL; los enlaces genéricos van al final. */
const unirDocumentos = (...listas: Documento[][]) =>
  listas
    .flat()
    .filter((d, i, todos) => todos.findIndex((x) => x.url === d.url) === i)
    .sort((a, b) => Number(esUrlGenerica(a.url)) - Number(esUrlGenerica(b.url)));

/** Conserva los enlaces de ambas fuentes y la URL específica si la nueva es genérica. */
function fusionarFuentes(nuevo: Fuentes, previo: Fuentes): Fuentes {
  return {
    fuenteUrl: esUrlGenerica(nuevo.fuenteUrl) && !esUrlGenerica(previo.fuenteUrl) ? previo.fuenteUrl : nuevo.fuenteUrl,
    documentos: unirDocumentos(previo.documentos, nuevo.documentos),
  };
}

/**
 * Añade a una convocatoria existente los enlaces de otra fuente (p. ej. su publicación en gob.pe).
 * Los datos estructurados de la fila no se tocan; la URL solo reemplaza a una genérica.
 */
export async function agregarFuente(id: number, nueva: Fuentes) {
  const db = getDb();
  const [previo] = await db
    .select({ fuenteUrl: convocatorias.fuenteUrl, documentos: convocatorias.documentos })
    .from(convocatorias)
    .where(eq(convocatorias.id, id));
  if (!previo) return;
  await db
    .update(convocatorias)
    .set({
      fuenteUrl: esUrlGenerica(previo.fuenteUrl) ? nueva.fuenteUrl : previo.fuenteUrl,
      documentos: unirDocumentos(nueva.documentos, previo.documentos),
      actualizadoEn: new Date(),
    })
    .where(eq(convocatorias.id, id));
}

const cacheCarreras: { id: number; slug: string; sinonimos: string[]; nombreNorm: string }[] = [];

async function idRegion(texto: string | null | undefined): Promise<{ id: number; slug: string; nombre: string }> {
  const db = getDb();
  const slug = slugRegion(texto);
  const filas = await db.select().from(regiones).where(eq(regiones.slug, slug)).limit(1);
  if (!filas[0]) throw new Error(`Región "${slug}" no existe. ¿Corriste pnpm db:seed?`);
  return filas[0];
}

async function catalogoCarreras() {
  if (!cacheCarreras.length) {
    const filas = await getDb().select().from(carreras);
    for (const c of filas) cacheCarreras.push({ id: c.id, slug: c.slug, sinonimos: c.sinonimos, nombreNorm: normalizar(c.nombre) });
  }
  return cacheCarreras;
}

async function idInstitucion(e: z.output<typeof ConvocatoriaEntrada>, regionId: number): Promise<number> {
  const db = getDb();
  const slug = slugify(e.institucion);
  const existente = await db.select({ id: instituciones.id }).from(instituciones).where(eq(instituciones.slug, slug)).limit(1);
  if (existente[0]) return existente[0].id;
  const [nueva] = await db
    .insert(instituciones)
    .values({
      nombre: e.institucion,
      slug,
      siglas: e.siglas ?? null,
      tipo: e.institucionTipo ?? (e.regimen === "privado" ? "privada" : "publica"),
      regionId,
    })
    .onConflictDoUpdate({ target: instituciones.slug, set: { nombre: e.institucion } })
    .returning({ id: instituciones.id });
  return nueva.id;
}

const cacheUbigeo = new Map<string, number | null>();
async function idLugar(tabla: "provincias" | "distritos", ubigeo: string | null): Promise<number | null> {
  if (!ubigeo) return null;
  const clave = `${tabla}:${ubigeo}`;
  if (!cacheUbigeo.has(clave)) {
    const t = tabla === "provincias" ? provincias : distritos;
    const [f] = await getDb().select({ id: t.id }).from(t).where(eq(t.ubigeo, ubigeo)).limit(1);
    cacheUbigeo.set(clave, f?.id ?? null);
  }
  return cacheUbigeo.get(clave) ?? null;
}

/** Campos cuyo cambio se registra en el historial (Change Detection Engine). */
const VIGILADOS = ["titulo", "sueldo", "vacantes", "fechaCierre", "estado", "etapas", "requisitos", "documentos", "modalidad", "regionId"] as const;

const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Busca una convocatoria vigente de la MISMA entidad y región con título muy parecido (pg_trgm),
 * publicada en los últimos 45 días: la misma oferta copiada en otro portal.
 */
export async function buscarSimilar(institucion: string, regionSlug: string, titulo: string): Promise<{ id: number; fuenteUrl: string } | null> {
  const db = getDb();
  const [inst] = await db.select({ id: instituciones.id }).from(instituciones).where(eq(instituciones.slug, slugify(institucion))).limit(1);
  if (!inst) return null;
  const [fila] = await db
    .select({ id: convocatorias.id, fuenteUrl: convocatorias.fuenteUrl })
    .from(convocatorias)
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(
      sql`${convocatorias.institucionId} = ${inst.id} and ${regiones.slug} = ${regionSlug} and ${convocatorias.estado} = 'publicada'
        and ${convocatorias.fechaPublicacion} >= ${hoyLima(-45)} and similarity(${convocatorias.titulo}, ${titulo}) >= 0.75`,
    )
    .orderBy(sql`similarity(${convocatorias.titulo}, ${titulo}) desc`)
    .limit(1);
  return fila ?? null;
}

export function huella(fuenteUrl: string, titulo: string, institucion: string) {
  return createHash("sha1")
    .update(`${fuenteUrl.trim()}|${normalizar(titulo)}|${normalizar(institucion)}`)
    .digest("hex");
}

export const huellaExterna = (idExterno: string) => createHash("sha1").update(`ext|${idExterno}`).digest("hex");

/** Devuelve cuáles de estos ids externos ya están en la BD (para no volver a descargar su detalle). */
export async function idsExternosExistentes(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const porHash = new Map(ids.map((id) => [huellaExterna(id), id]));
  const filas = await getDb()
    .select({ h: convocatorias.fuenteHash })
    .from(convocatorias)
    .where(inArray(convocatorias.fuenteHash, [...porHash.keys()]));
  return new Set(filas.map((f) => porHash.get(f.h)!));
}

/**
 * Inserta o actualiza una convocatoria.
 * - Sin `id`: idempotente por fuenteUrl + título + institución (importaciones repetidas no duplican).
 * - Con `id`: edita esa fila (panel admin), aunque cambie el título.
 * - `fusionar` (fuentes automáticas): conserva los enlaces que otra fuente ya añadió a la fila.
 */
export async function guardarConvocatoria(
  entrada: ConvocatoriaEntrada,
  opciones: { id?: number; fusionar?: boolean } = {},
): Promise<ResultadoGuardado> {
  const e = ConvocatoriaEntrada.parse(entrada);
  const db = getDb();
  const region = await idRegion(e.region ?? e.ubicacion);
  const institucionId = await idInstitucion(e, region.id);
  const lugar = region.slug === "nacional" ? null : ubicarEnRegion([e.ubicacion, e.region].filter(Boolean).join(" - "), region.nombre);

  const textoNorm = normalizar(
    [e.titulo, e.resumen, ...(e.requisitos ?? []), ...(e.funciones ?? []), ...(e.carreras ?? [])].join(" "),
  );

  // Carreras: las indicadas explícitamente + las detectadas en el texto.
  const catalogo = await catalogoCarreras();
  const explicitas = (e.carreras ?? []).map(normalizar);
  const detectadas = new Set(carrerasEn(textoNorm)); // mismo detector que el reproceso (incluye formas femeninas)
  const idsCarreras = catalogo
    .filter((c) => explicitas.some((x) => x === c.nombreNorm || c.sinonimos.includes(x)) || detectadas.has(c.slug))
    .map((c) => c.id);

  const hash = e.idExterno ? huellaExterna(e.idExterno) : huella(e.fuenteUrl, e.titulo, e.institucion);
  const etiquetaInst = e.siglas || e.institucion;
  const slug = `${slugify(`${e.titulo} ${etiquetaInst} ${region.nombre}`, 90)}-${hash.slice(0, 6)}`;
  const nombresCarreras = catalogo.filter((c) => idsCarreras.includes(c.id)).map((c) => c.nombreNorm);

  const valores = {
    slug,
    institucionId,
    titulo: e.titulo,
    codigoProceso: e.codigoProceso ?? null,
    regimen: e.regimen ?? inferirRegimen(normalizar(`${e.titulo} ${e.codigoProceso ?? ""} ${e.resumen ?? ""}`)),
    nivel: e.nivel ?? inferirNivel(textoNorm),
    modalidad: e.modalidad ?? "presencial",
    regionId: region.id,
    provinciaId: await idLugar("provincias", lugar?.provinciaUbigeo ?? null),
    distritoId: await idLugar("distritos", lugar?.distritoUbigeo ?? null),
    ubicacion: e.ubicacion ?? null,
    fuente: e.fuente ?? (e.idExterno ? e.idExterno.split(":")[0] : "manual"),
    vistoEn: new Date(),
    sueldo: e.sueldo ?? null,
    vacantes: e.vacantes ?? null,
    fechaPublicacion: e.fechaPublicacion ?? hoyLima(),
    fechaCierre: e.fechaCierre ?? null,
    estado: e.estado ?? (e.fechaCierre && e.fechaCierre < hoyLima() ? "vencida" : "publicada"),
    fuenteUrl: e.fuenteUrl,
    fuenteHash: hash,
    resumen: e.resumen ?? null,
    requisitos: e.requisitos ?? [],
    funciones: e.funciones ?? [],
    documentos: e.documentos ?? [],
    etapas: (e.etapas ?? []).map((x) => ({ nombre: x.nombre, fecha: x.fecha ?? null })),
    destacadoHasta: e.destacadoHasta ? new Date(e.destacadoHasta) : null,
    busqueda: normalizar(
      [textoNorm, e.institucion, e.siglas, region.nombre, e.ubicacion, ...nombresCarreras].join(" "),
    ),
  } satisfies typeof convocatorias.$inferInsert;

  if (opciones.fusionar) {
    const [previo] = await db
      .select({ fuenteUrl: convocatorias.fuenteUrl, documentos: convocatorias.documentos })
      .from(convocatorias)
      .where(opciones.id ? eq(convocatorias.id, opciones.id) : eq(convocatorias.fuenteHash, hash));
    if (previo) Object.assign(valores, fusionarFuentes(valores, previo));
  }

  // Estado previo para el historial de cambios.
  const [anterior] = await db
    .select({
      titulo: convocatorias.titulo,
      sueldo: convocatorias.sueldo,
      vacantes: convocatorias.vacantes,
      fechaCierre: convocatorias.fechaCierre,
      estado: convocatorias.estado,
      etapas: convocatorias.etapas,
      requisitos: convocatorias.requisitos,
      documentos: convocatorias.documentos,
      modalidad: convocatorias.modalidad,
      regionId: convocatorias.regionId,
    })
    .from(convocatorias)
    .where(opciones.id ? eq(convocatorias.id, opciones.id) : eq(convocatorias.fuenteHash, hash))
    .limit(1);

  // Al actualizar no se cambia el slug: la URL ya puede estar indexada.
  const { slug: _slugNuevo, ...sinSlug } = valores;
  const retorno = { id: convocatorias.id, slug: convocatorias.slug, creado: sql<boolean>`(xmax = 0)` };
  const [fila] = opciones.id
    ? await db
        .update(convocatorias)
        .set({ ...sinSlug, actualizadoEn: new Date() })
        .where(eq(convocatorias.id, opciones.id))
        .returning(retorno)
    : await db
        .insert(convocatorias)
        .values(valores)
        .onConflictDoUpdate({ target: convocatorias.fuenteHash, set: { ...sinSlug, actualizadoEn: new Date() } })
        .returning(retorno);
  if (!fila) throw new Error(`No existe la convocatoria ${opciones.id}`);

  if (anterior) {
    const previo = anterior as Record<string, unknown>;
    const nuevo = valores as Record<string, unknown>;
    const diferencias = VIGILADOS.filter((k) => !igual(previo[k], nuevo[k]));
    if (diferencias.length) {
      await db.insert(cambios).values(
        diferencias.map((campo) => ({
          convocatoriaId: fila.id,
          campo,
          antes: previo[campo] ?? null,
          despues: nuevo[campo] ?? null,
          origen: valores.fuente,
          url: valores.fuenteUrl,
        })),
      );
    }
  }

  // Requisitos estructurados con evidencia: líneas del detalle + segmentos de documentos (PDF).
  const origenLineas: SegmentoFuente["origen"] = valores.fuente === "admin" || valores.fuente === "manual" ? "manual" : "detalle_html";
  const segmentos: SegmentoFuente[] = [
    ...(e.requisitos ?? []).map((t) => ({ texto: t, origen: origenLineas })),
    ...(e.segmentos ?? []).map((x) => ({ texto: x.texto, origen: x.origen, documentoUrl: x.documentoUrl ?? null, pagina: x.pagina ?? null })),
  ];
  const extraidos = extraerRequisitos(segmentos);
  if (extraidos.length || anterior) {
    await db.delete(requisitos).where(eq(requisitos.convocatoriaId, fila.id));
    if (extraidos.length) {
      const idsPorSlug = new Map((await catalogoCarreras()).map((c) => [c.slug, c.id]));
      await db.insert(requisitos).values(
        extraidos.map((r) => ({
          convocatoriaId: fila.id,
          tipo: r.tipo,
          obligatoriedad: r.obligatoriedad,
          texto: r.texto.slice(0, 400),
          meses: r.meses,
          nivel: r.nivel,
          carreraIds: r.carreras.map((sl) => idsPorSlug.get(sl)).filter((x): x is number => !!x),
          origen: r.origen,
          documentoUrl: r.documentoUrl,
          pagina: r.pagina,
          fragmento: r.fragmento,
        })),
      );
    }
  }

  await db.delete(convocatoriaCarreras).where(eq(convocatoriaCarreras.convocatoriaId, fila.id));
  if (idsCarreras.length) {
    await db
      .insert(convocatoriaCarreras)
      .values(idsCarreras.map((carreraId) => ({ convocatoriaId: fila.id, carreraId })))
      .onConflictDoNothing();
  }
  return { id: fila.id, slug: fila.slug, creado: Boolean(fila.creado) };
}

export type ResumenLote = { creadas: number; actualizadas: number; errores: { indice: number; error: string }[]; slugs: string[] };

export async function importarLote(entradas: unknown[], opciones: { fusionar?: boolean } = {}): Promise<ResumenLote> {
  const r: ResumenLote = { creadas: 0, actualizadas: 0, errores: [], slugs: [] };
  for (const [indice, entrada] of entradas.entries()) {
    try {
      const g = await guardarConvocatoria(entrada as ConvocatoriaEntrada, opciones);
      g.creado ? r.creadas++ : r.actualizadas++;
      r.slugs.push(g.slug);
    } catch (err) {
      const msg = err instanceof z.ZodError ? z.prettifyError(err) : (err as Error).message;
      r.errores.push({ indice, error: msg });
    }
  }
  return r;
}

export { CARRERAS, carreraSlug };
