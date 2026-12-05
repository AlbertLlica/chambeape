import { getDb, normalizar, REGIONES, seccionPerfil, slugRegion } from "@chambea/core";
import { cambios, convocatorias, instituciones } from "@chambea/core/schema";
import { and, eq, sql } from "drizzle-orm";
import {
  agregarFuente,
  buscarDuplicados,
  esUrlGenerica,
  idsExternosExistentes,
  importarLote,
  numeroProceso,
  urlsExistentes,
  type ConvocatoriaEntrada,
} from "@chambea/core/ingesta";
import { archivarPdf } from "@chambea/core/documentos";
import { espera, formatoOracion, formatoTitulo, montoSoles, textoPlano } from "./texto-html";

/**
 * gob.pe (Plataforma Digital Única del Estado): cada entidad publica ahí las bases de sus
 * convocatorias (CAS, 276, 728, prácticas) como "informes y publicaciones", con URL propia.
 * Es la misma fuente que usan los blogs de empleo estatal.
 *
 * Se usa la búsqueda pública (busquedas.json, ordenada por lo más reciente) SOLO en su
 * primera página: el robots.txt de gob.pe prohíbe paginar con `sheet=`, así que en lugar de
 * recorrer el archivo se consulta con frecuencia y se recoge lo nuevo de cada término.
 * De cada publicación se lee la página y el PDF de las bases (sueldo, lugar, cronograma).
 */

const BASE = "https://www.gob.pe";
const UA = `Mozilla/5.0 (compatible; ChambeaPE-bot/1.0; +${process.env.SITE_URL ?? "https://chambea.pe"}/contacto)`;
const PAUSA = Number(process.env.GOBPE_PAUSA_MS ?? 2000);
const MAX_PDF = 12 * 1024 * 1024;

/** Términos de búsqueda: cada uno devuelve sus 25 publicaciones más recientes. */
const TERMINOS = [
  "convocatoria cas",
  "proceso cas",
  "proceso de selección cas",
  "convocatoria 276",
  "concurso público de méritos",
  "convocatoria 728",
  "contratación de personal",
  "convocatoria de personal",
  "prácticas preprofesionales",
  "prácticas profesionales",
  "convocatoria docente",
  "suplencia",
  // Novedades de procesos ya publicados (se registran como cambios, no como convocatorias nuevas)
  "fe de erratas cas",
  "comunicado convocatoria cas",
];

/** Avisos que modifican una convocatoria existente: se enlazan a ella en el historial de cambios. */
const NOVEDAD =
  /\b(fe de erratas|comunicado|postergacion|prorroga|ampliacion( de(l)? (cronograma|plazo))?|suspension|cancelacion|rectificacion|modificacion( de(l)? cronograma)?|reprogramacion|nuevo cronograma)\b/;

const ES_EMPLEO =
  /\b(cas|1057|276|728|convocatoria|concurso|proceso de seleccion|seleccion de personal|contratacion de personal|practicas|practicante|plazas?|vacantes?|suplencia|docentes?|serums)\b/;
const NO_ES_EMPLEO =
  /\b(oxi|29230|adquisicion|bienes|obras?|licitacion|subasta|contrataciones menores|fe de erratas|resultados?|comunicados?|actas?|ganador(es)?|aptos|evaluacion curricular|entrevistas?|postergacion|suspension|cancelacion|desiert[oa]|nulidad|rectificacion|cotizacion|consultoria|proveedor(es)?|terrenos?|becas?|locacion|alquiler|arrendamiento|mantenimiento|reconocimiento|felicita|saludo|cuadro de meritos|encargatura|preliminar|modulo|reasignacion|rotacion|designacion|procuradores?|requerimientos?|req)\b/;

export class BloqueoGobpe extends Error {}

type Resultado = { id: string; url: string; titulo: string; institucion: string; fecha: string | null };

let peticiones = 0;
async function pedir(url: string): Promise<Response> {
  if (peticiones++ > 0) await espera(PAUSA);
  const res = await fetch(url, {
    headers: { "user-agent": UA, "accept-language": "es-PE,es;q=0.9" },
    signal: AbortSignal.timeout(45_000),
  });
  if (res.status === 403 || res.status === 429 || res.status >= 500) throw new BloqueoGobpe(`gob.pe respondió HTTP ${res.status}`);
  return res;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
const mes = (m: string) => {
  const n = normalizar(m).replace("septiembre", "setiembre");
  return MESES.indexOf(n) + 1;
};
const iso = (a: number, m: number, d: number) =>
  m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;

const RE_FECHA =
  /(\d{1,2})\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|se(?:p)?tiembre|octubre|noviembre|diciembre)(?:\s*(?:de|del)?\s*(20\d{2}))?|(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2}|\d{2})\b/gi;

/** Fechas de un texto en orden. Sin año explícito, toma el de la fecha siguiente o `anioRef`. */
function fechasEn(texto: string, anioRef: number) {
  const brutas = [...texto.matchAll(RE_FECHA)].map((m) => ({
    i: m.index!,
    fin: m.index! + m[0].length,
    d: Number(m[1] ?? m[4]),
    m: m[2] ? mes(m[2]) : Number(m[5]),
    a: m[3] ? Number(m[3]) : m[6] ? Number(m[6].length === 2 ? `20${m[6]}` : m[6]) : null,
  }));
  return brutas.map((f, k) => {
    const a = f.a ?? brutas.slice(k + 1).find((x) => x.a)?.a ?? anioRef;
    return { i: f.i, fin: f.fin, fecha: iso(a, f.m, f.d) };
  });
}

/** Primera fecha (o fin del rango "del X al Y") que sigue a la etapa indicada en el cronograma. */
function fechaEtapa(texto: string, etapa: RegExp, anioRef: number): string | null {
  const m = etapa.exec(texto);
  if (!m) return null;
  const tramo = texto.slice(m.index, m.index + 450);
  const fechas = fechasEn(tramo, anioRef);
  if (!fechas.length) return null;
  const [primera, segunda] = fechas;
  if (segunda && /^\s*(?:al|hasta(?:\s+el)?|[-–])\s*$/i.test(tramo.slice(primera.fin, segunda.i))) return segunda.fecha;
  return primera.fecha;
}

const ETAPAS: [string, RegExp][] = [
  [
    "Postulación (presentación de la hoja de vida)",
    /(presentaci[oó]n|recepci[oó]n|registro|inscripci[oó]n|env[ií]o|entrega)\s[^.]{0,60}?(hoja de vida|expediente|curr[ií]cul|cv\b|postulaci[oó]n|ficha|documentos|propuestas?)|postulaci[oó]n\s+(virtual|presencial|en l[ií]nea)/i,
  ],
  ["Evaluación curricular", /evaluaci[oó]n\s+(curricular|de\s+(la\s+)?hoja de vida|de\s+expedientes)/i],
  ["Evaluación de conocimientos", /evaluaci[oó]n\s+(de\s+)?conocimientos|examen\s+(escrito|de conocimientos)/i],
  ["Entrevista personal", /entrevista\s+(personal|final|virtual)?/i],
  ["Resultados finales", /resultados?\s+final(es)?/i],
];

/** Lo que se puede leer con seguridad de las bases en PDF. */
function leerBases(texto: string, anioRef: number) {
  const t = texto.replace(/\s+/g, " ");
  const iCrono = t.search(/cronograma/i);
  const crono = iCrono >= 0 ? t.slice(iCrono) : t;

  const monto = t.match(
    /(remuneraci[oó]n|contraprestaci[oó]n|retribuci[oó]n|subvenci[oó]n|honorarios?)(\s+(mensual|econ[oó]mica))?[^S\d]{0,60}S\/\s*\.?\s*([\d.,]+)/i,
  );
  const leido = monto ? montoSoles(monto[4]) : null;

  const lugar = t.match(/lugar de (prestaci[oó]n del servicio|trabajo|las pr[aá]cticas)\s*:?\s*(.{4,160}?)(?=\s+(duraci[oó]n|remuneraci|contraprestaci|inicio|horario|modalidad)|\.\s)/i)?.[2];
  const tramo = (re: RegExp, corte: RegExp) => {
    const m = re.exec(t);
    if (!m) return null;
    const resto = t.slice(m.index + m[0].length, m.index + m[0].length + 400);
    const fin = resto.search(corte);
    const v = (fin > 0 ? resto.slice(0, fin) : resto.slice(0, 250)).replace(/^[\s:–-]+/, "").trim();
    // Descarta lo que no es un requisito: formularios en blanco, citas de normas o frases cortadas.
    if (v.length < 8 || !/^[A-ZÁÉÍÓÚÑ0-9]/.test(v) || /\(\s*\)|\bley\b|decreto|especificar|nombre del|▪|_{3,}/i.test(v)) return null;
    return formatoOracion(v);
  };
  const formacion = tramo(
    /(formaci[oó]n acad[eé]mica|nivel acad[eé]mico|grado acad[eé]mico)(,?\s*grado acad[eé]mico y\/o nivel de estudios)?/i,
    /\s(experiencia|cursos|conocimientos|competencias|especializaci[oó]n|habilidades|requisitos adicionales)\b/i,
  );
  const experiencia = tramo(/\bexperiencia(\s+(laboral|general))?\b(?!\s+espec)/i, /\s(formaci[oó]n|competencias|cursos|conocimientos|nivel acad|habilidades|grado acad)\b/i);

  const etapas = ETAPAS.map(([nombre, re]) => ({ nombre, fecha: fechaEtapa(crono, re, anioRef) })).filter((e) => e.fecha);
  return {
    sueldo: leido && leido >= 300 && leido <= 60000 ? leido : null,
    lugar: lugar?.trim() ?? null,
    formacion,
    experiencia,
    numero: numeroProceso(t.slice(0, 3000).match(/(proceso|convocatoria|concurso)[^.]{0,40}?n\s*[°º.]*\s*0*\d{1,4}\s*-\s*20\d{2}/i)?.[0]),
    etapas,
    cierre: etapas.find((e) => e.nombre.startsWith("Postulación"))?.fecha ?? null,
  };
}

/** Descarga las bases, las archiva (archivo + texto por página) y devuelve el texto. */
async function textoPdf(url: string): Promise<{ texto: string; paginas: string[] } | null> {
  try {
    const res = await pedir(url);
    if (!res.ok || Number(res.headers.get("content-length") ?? 0) > MAX_PDF) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_PDF) return null;
    const doc = await archivarPdf(url, buf);
    if (doc.escaneado) return null; // escaneado (solo imagen): sin texto útil hasta pasar por OCR
    return { texto: doc.textoPaginas.join("\n"), paginas: doc.textoPaginas };
  } catch (e) {
    if (e instanceof BloqueoGobpe) throw e;
    return null;
  }
}

/** Páginas del PDF que contienen el perfil/requisitos, como segmentos con su número de página. */
function segmentosPerfil(url: string, paginas: string[]) {
  return paginas
    .map((texto, i) => ({ texto, pagina: i + 1 }))
    .filter((p) => /perfil del puesto|requisitos|formaci[oó]n acad[eé]mica|experiencia/i.test(p.texto))
    .slice(0, 6)
    .map((p) => ({ texto: seccionPerfil(p.texto), origen: "pdf" as const, documentoUrl: url, pagina: p.pagina }));
}

/** Región más mencionada en las bases (al menos 2 veces), para entidades sin sede registrada. */
function regionEnTexto(texto: string): string | null {
  const t = ` ${normalizar(texto).replace(/[^a-zñ0-9]+/g, " ")} `;
  const conteo = REGIONES.map((r) => [r.nombre, t.split(` ${normalizar(r.nombre)} `).length - 1] as const).filter(([, n]) => n >= 2);
  // "Lima" aparece en normas y direcciones de entidades nacionales: solo cuenta si no hay otra.
  conteo.sort((a, b) => Number(a[0] === "Lima") - Number(b[0] === "Lima") || b[1] - a[1]);
  return conteo[0]?.[0] ?? null;
}

/** Región de la entidad según su sede central en gob.pe ("… - Maras - Urubamba - Cusco - Perú"). */
const cacheSedes = new Map<string, string | null>();
async function regionDeSede(slugEntidad: string): Promise<string | null> {
  if (!cacheSedes.has(slugEntidad)) {
    const html = await (await pedir(`${BASE}/institucion/${slugEntidad}/sedes`)).text();
    const dep = textoPlano(html).match(/-\s*([^-]{3,40}?)\s*-\s*Per[uú]\b/)?.[1] ?? null;
    cacheSedes.set(slugEntidad, dep);
  }
  return cacheSedes.get(slugEntidad) ?? null;
}

async function buscarRecientes(termino: string): Promise<Resultado[]> {
  const url = `${BASE}/busquedas.json?contenido[]=publicaciones&sort_by=recent&term=${encodeURIComponent(termino)}`;
  const json = (await (await pedir(url)).json()) as { data?: { attributes?: { results?: Record<string, unknown>[] } } };
  const filas = json.data?.attributes?.results;
  if (!Array.isArray(filas)) throw new BloqueoGobpe("La búsqueda de gob.pe cambió de formato");
  return filas.flatMap((r) => {
    const a = String(r.url ?? "").match(/href="(\/institucion\/[^"]+\/informes-publicaciones\/(\d+)-[^"]*)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a || r.searchable_type !== "Report") return [];
    const [, ruta, id, tituloHtml] = a;
    const sub = String(r.content_sub_title_card ?? "");
    return [
      {
        id,
        url: `${BASE}${ruta}`,
        titulo: textoPlano(tituloHtml),
        institucion: (sub.includes(" - ") ? sub.slice(sub.indexOf(" - ") + 3) : sub).replace(/\s+/g, " ").trim(),
        fecha: fechasEn(String(r.publication ?? ""), new Date().getFullYear())[0]?.fecha ?? null,
      },
    ];
  });
}

/**
 * Sectores que se siguen entidad por entidad. La búsqueda general ordenada por fecha devuelve
 * lo más nuevo de TODO el Estado (casi igual para cualquier término), así que las convocatorias
 * de un hospital o de INGEMMET se pierden entre cientos. Aquí se buscan las entidades del sector
 * (1.ª página de la búsqueda de instituciones) y se lee la 1.ª página de su listado
 * "Convocatorias de trabajo". Ninguna de las dos usa `sheet=`, que robots.txt prohíbe.
 */
export const SECTORES: Record<string, string[]> = {
  salud: [
    "hospital",
    "hospital regional",
    "hospital nacional",
    "instituto nacional de salud",
    "dirección regional de salud",
    "gerencia regional de salud",
    "diris",
    "red de salud",
    "red integrada de salud",
  ],
  mineria: [
    "ingemmet",
    "oefa",
    "osinergmin",
    "ministerio de energía y minas",
    "activos mineros",
    "dirección regional de energía y minas",
  ],
};

/** La búsqueda de instituciones devuelve también entidades ajenas (IRTP, Cancillería…): se filtran por nombre. */
const ES_DEL_SECTOR: Record<keyof typeof SECTORES, RegExp> = {
  salud: /\b(salud|hospital|diris|diresa|geresa|essalud|minsa|materno|perinatal|oftalmolog|neurolog|enfermedades|rehabilitacion|del nino|cancer|neoplasic|psiquiatr|sanidad|cardiovascular|medicina|clinica)/,
  mineria: /\b(miner[oa]|mineria|energia,? minas|ingemmet|oefa|osinergmin|geologic|metalurgic|evaluacion y fiscalizacion ambiental)/,
};

type Entidad = { slug: string; nombre: string };

async function buscarEntidades(termino: string): Promise<Entidad[]> {
  const url = `${BASE}/busquedas.json?contenido[]=instituciones&term=${encodeURIComponent(termino)}`;
  const json = (await (await pedir(url)).json()) as { data?: { attributes?: { results?: Record<string, unknown>[] } } };
  const filas = json.data?.attributes?.results;
  if (!Array.isArray(filas)) throw new BloqueoGobpe("La búsqueda de instituciones de gob.pe cambió de formato");
  return filas.flatMap((r) => {
    const slug = String(r.action_url ?? "").match(/^\/(?:institucion\/)?([a-z0-9-]+)$/i)?.[1];
    if (r.searchable_type !== "Institution" || !slug) return [];
    return [{ slug, nombre: String(r.name_with_parent ?? "").replace(/\s+/g, " ").trim() }];
  });
}

/** 1.ª página (lo más reciente) del listado "Convocatorias de trabajo" de una entidad. */
async function listarConvocatoriasEntidad(e: Entidad): Promise<Resultado[]> {
  const res = await pedir(`${BASE}/institucion/${e.slug}/informes-publicaciones/tipos/80-convocatorias-de-trabajo`);
  if (res.status === 404) return [];
  const html = await res.text();
  const items = html.split(/<li class="hover:bg-gray-70/).slice(1);
  return items.flatMap((li) => {
    const a = li.match(/href="(\/institucion\/[^"]+\/informes-publicaciones\/(\d+)-[^"]*)">([\s\S]*?)<\/a>/);
    if (!a) return [];
    const [, ruta, id, tituloHtml] = a;
    const fecha = li.match(/datetime="(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    return [{ id, url: `${BASE}${ruta}`, titulo: textoPlano(tituloHtml), institucion: e.nombre, fecha }];
  });
}

/** Convocatorias recientes de las entidades de los sectores seguidos. */
async function recientesPorSector(): Promise<Resultado[]> {
  const entidades = new Map<string, Entidad>();
  for (const [sector, terminos] of Object.entries(SECTORES)) {
    const filtro = ES_DEL_SECTOR[sector as keyof typeof SECTORES];
    for (const t of terminos) {
      for (const e of await buscarEntidades(t)) if (filtro.test(normalizar(e.nombre))) entidades.set(e.slug, e);
    }
  }
  console.log(`[gobpe:sectores] ${entidades.size} entidades de salud y minería`);
  const salida: Resultado[] = [];
  for (const e of entidades.values()) {
    try {
      salida.push(...(await listarConvocatoriasEntidad(e)));
    } catch (err) {
      if (err instanceof BloqueoGobpe) throw err;
      console.warn(`[gobpe:sectores] ${e.slug}:`, (err as Error).message);
    }
  }
  return salida;
}

export function esNovedad(titulo: string) {
  const n = normalizar(titulo);
  return NOVEDAD.test(n) && /\b(cas|1057|276|728|convocatoria|concurso|proceso|practicas)\b/.test(n);
}

/** Registra el aviso en el historial de la convocatoria que modifica (misma entidad y N.° de proceso). */
async function registrarNovedad(r: Resultado, slugs: string[]): Promise<boolean> {
  const numero = numeroProceso(r.titulo);
  if (!numero) return false;
  const objetivo = await buscarDuplicados(r.institucion, numero, /practic/.test(normalizar(r.titulo)));
  if (!objetivo.length) return false;
  const db = getDb();
  for (const d of objetivo) {
    const [ya] = await db.select({ id: cambios.id }).from(cambios).where(and(eq(cambios.convocatoriaId, d.id), eq(cambios.url, r.url))).limit(1);
    if (ya) continue;
    await db.insert(cambios).values({ convocatoriaId: d.id, campo: "comunicado", antes: null, despues: { titulo: r.titulo, fecha: r.fecha }, origen: "gobpe", url: r.url });
    await agregarFuente(d.id, { fuenteUrl: d.fuenteUrl, documentos: [{ titulo: `Comunicado: ${formatoOracion(r.titulo).slice(0, 120)}`, url: r.url }] });
    slugs.push(d.slug);
  }
  return true;
}

export function esConvocatoriaLaboral(titulo: string) {
  const n = normalizar(titulo);
  return ES_EMPLEO.test(n) && !NO_ES_EMPLEO.test(n);
}

const nombreArchivo = (u: string) => {
  const archivo = decodeURIComponent(new URL(u).pathname.split("/").pop() ?? "documento");
  const ext = archivo.split(".").pop()?.toUpperCase() ?? "";
  const nombre = archivo.replace(/\.[a-z0-9]+$/i, "").replace(/^\d+-/, "").replace(/[-_]+/g, " ").trim();
  return `${formatoOracion(nombre.charAt(0).toUpperCase() + nombre.slice(1)) || "Documento"} (${ext})`;
};

async function aEntrada(
  r: Resultado,
): Promise<{ entrada: ConvocatoriaEntrada; numero: string | null; practicas: boolean; documentos: { titulo: string; url: string }[] }> {
  const html = await (await pedir(r.url)).text();
  const enlaces = [...new Set([...html.matchAll(/href="(https:\/\/cdn\.www\.gob\.pe\/uploads\/document\/file\/[^"?]+)/g)].map((m) => m[1]))].filter(
    (u) => !/\/preview_/.test(u),
  );
  const pdfs = enlaces.filter((u) => /\.pdf$/i.test(u));
  // Cuerpo de la publicación (sin cabecera ni pie): a veces trae el perfil y el enlace de postulación.
  const i = html.indexOf("<h1");
  const cuerpoHtml = html.slice(i, html.indexOf("<footer", i) > 0 ? html.indexOf("<footer", i) : undefined);
  const externos = [...new Set([...cuerpoHtml.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]))].filter(
    (u) => !/(^https?:\/\/([a-z0-9-]+\.)*gob\.pe\/?$)|www\.gob\.pe|cdn\.www\.gob\.pe|digital\.gob\.pe|congreso\.gob\.pe|facebook|twitter|x\.com|whatsapp|linkedin|youtube|instagram|tiktok/i.test(u),
  );
  // El primer PDF suele ser las bases completas de la convocatoria.
  const documentos = [
    ...enlaces.map((u) => ({ titulo: u === pdfs[0] ? "Bases de la convocatoria (PDF)" : nombreArchivo(u), url: u })),
    ...externos.slice(0, 3).map((u) => ({ titulo: `Postulación o información en ${new URL(u).hostname.replace(/^www\./, "")}`, url: u })),
  ];
  const anio = Number(r.fecha?.slice(0, 4)) || new Date().getFullYear();

  const pdf = pdfs[0] ? await textoPdf(pdfs[0]) : null;
  const texto = pdf?.texto ?? null;
  const b = leerBases(`${textoPlano(cuerpoHtml)} ${texto ?? ""}`, anio);

  const slugEntidad = r.url.split("/")[4];
  let region = b.lugar && slugRegion(b.lugar) !== "nacional" ? b.lugar : null;
  // "Asistente administrativo - DCR Cajamarca": la sede del puesto suele ir en el título.
  if (!region && slugRegion(r.titulo) !== "nacional") region = r.titulo;
  if (!region && slugRegion(r.institucion) !== "nacional") region = r.institucion;
  if (!region) region = await regionDeSede(slugEntidad);
  if (!region && texto) region = regionEnTexto(texto);

  const titulo = formatoTitulo(r.titulo).replace(/\s*\|\s*/g, " – ").slice(0, 200);
  const numero = numeroProceso(r.titulo) ?? b.numero ?? null;
  const practicas = /bpractic/.test(normalizar(r.titulo));
  const vacantes = Number(r.titulo.match(/vacantes?\s*:?\s*(\d{1,3})\b/i)?.[1] ?? r.titulo.match(/\b(\d{1,3})\s*vacantes?\b/i)?.[1]) || null;
  // Un cierre muy lejos de la publicación indica una fecha mal leída: mejor "no especificado".
  // Si ya pasó, se guarda igual y queda como vencida (así no se vuelve a descargar).
  const cierre = b.cierre && r.fecha && b.cierre >= sumarDias(r.fecha, -30) && b.cierre <= sumarDias(r.fecha, 120) ? b.cierre : null;

  const fmt = (f: string) => f.split("-").reverse().join("/");
  const resumen = [
    `${r.institucion} publicó en gob.pe la convocatoria «${titulo}»`,
    r.fecha ? ` el ${fmt(r.fecha)}` : "",
    ".",
    b.sueldo ? ` Remuneración según las bases: S/ ${b.sueldo.toLocaleString("es-PE")} mensuales.` : "",
    b.lugar ? ` Lugar de trabajo: ${formatoOracion(b.lugar).replace(/\.$/, "")}.` : "",
    cierre ? ` Presentación de la hoja de vida hasta el ${fmt(cierre)}, según el cronograma de las bases.` : " Revisa en las bases el cronograma de postulación.",
  ].join("");

  return {
    numero,
    practicas,
    documentos,
    entrada: {
      idExterno: `gobpe:${r.id}`,
      titulo,
      institucion: formatoTitulo(r.institucion),
      region,
      regimen: practicas ? "practicas" : undefined,
      ubicacion: b.lugar ? formatoOracion(b.lugar).slice(0, 150) : null,
      codigoProceso: numero ? `N.° ${numero.replace(/^(\d+)/, (n) => n.padStart(3, "0"))}` : null,
      sueldo: b.sueldo ?? null,
      vacantes,
      fechaPublicacion: r.fecha,
      fechaCierre: cierre,
      fuenteUrl: r.url,
      resumen,
      requisitos: [b.formacion && `Formación: ${b.formacion}`, b.experiencia && `Experiencia: ${b.experiencia}`].filter((x): x is string => !!x),
      documentos,
      etapas: b.etapas,
      fuente: "gobpe",
      // Perfil del puesto de las bases, página por página: los requisitos quedan citados con su página.
      segmentos: pdf ? segmentosPerfil(pdfs[0], pdf.paginas) : [],
    },
  };
}

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Fichas creadas desde gob.pe cuya convocatoria luego apareció en SERVIR (o que no se
 * reconocieron como la misma al crearlas): se pasan sus enlaces a la de SERVIR y se eliminan.
 */
async function fusionarConServir(slugs: string[]) {
  const db = getDb();
  const soloGobpe = await db
    .select({
      id: convocatorias.id,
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
    .where(
      and(
        eq(convocatorias.estado, "publicada"),
        sql`${convocatorias.fuenteUrl} like 'https://www.gob.pe/institucion/%'`,
        sql`${convocatorias.documentos}::text not like '%app.servir.gob.pe%'`,
      ),
    );
  let n = 0;
  for (const g of soloGobpe) {
    const numero = numeroProceso(g.codigoProceso) ?? numeroProceso(g.titulo);
    const servir = (await buscarDuplicados(g.institucion, numero, g.regimen === "practicas")).filter(
      (d) => d.id !== g.id && d.documentos.some((x) => esUrlGenerica(x.url)),
    );
    if (!servir.length) continue;
    for (const d of servir) {
      await agregarFuente(d.id, { fuenteUrl: g.fuenteUrl, documentos: [{ titulo: "Publicación en gob.pe", url: g.fuenteUrl }, ...g.documentos] });
      slugs.push(d.slug);
    }
    await db.delete(convocatorias).where(eq(convocatorias.id, g.id));
    n++;
  }
  if (n) console.log(`[gobpe] ${n} fichas de gob.pe fusionadas con su convocatoria de SERVIR`);
  return n;
}

/** Recoge las convocatorias nuevas publicadas en gob.pe y las guarda (o enlaza con la de SERVIR). */
export async function sincronizarGobpe(o: { diasMax?: number; sectores?: boolean } = {}) {
  peticiones = 0;
  const resultado = { candidatas: 0, nuevas: 0, enlazadas: 0, comunicados: 0, errores: 0, slugs: [] as string[], detenido: null as string | null };
  const limite = sumarDias(new Date().toISOString().slice(0, 10), -(o.diasMax ?? 20));
  try {
    resultado.enlazadas += await fusionarConServir(resultado.slugs);
    const vistos = new Map<string, Resultado>();
    const novedades = new Map<string, Resultado>();
    const clasificar = (r: Resultado) => {
      if (r.fecha && r.fecha < limite) return;
      if (esNovedad(r.titulo)) novedades.set(r.id, r);
      else if (!vistos.has(r.id) && esConvocatoriaLaboral(r.titulo)) vistos.set(r.id, r);
    };
    if (o.sectores) (await recientesPorSector()).forEach(clasificar);
    else for (const termino of TERMINOS) (await buscarRecientes(termino)).forEach(clasificar);
    for (const r of novedades.values()) {
      if (await registrarNovedad(r, resultado.slugs)) resultado.comunicados++;
    }
    const lista = [...vistos.values()];
    const porId = await idsExternosExistentes(lista.map((r) => `gobpe:${r.id}`));
    const porUrl = await urlsExistentes(lista.filter((r) => !porId.has(`gobpe:${r.id}`)).map((r) => r.url));
    const nuevas = lista.filter((r) => !porId.has(`gobpe:${r.id}`) && !porUrl.has(r.url));
    resultado.candidatas = lista.length;

    for (const r of nuevas) {
      try {
        const { entrada, numero, practicas, documentos } = await aEntrada(r);
        // ¿Ya la tenemos desde SERVIR? Entonces solo se añaden el enlace directo y las bases.
        const duplicadas = await buscarDuplicados(entrada.institucion, numero, practicas);
        if (duplicadas.length) {
          for (const d of duplicadas) {
            await agregarFuente(d.id, { fuenteUrl: r.url, documentos: [{ titulo: "Publicación en gob.pe", url: r.url }, ...documentos] });
            resultado.slugs.push(d.slug);
          }
          resultado.enlazadas++;
          continue;
        }
        const g = await importarLote([entrada], { fusionar: true });
        resultado.nuevas += g.creadas;
        resultado.errores += g.errores.length;
        resultado.slugs.push(...g.slugs);
        for (const e of g.errores) console.warn(`[gobpe] ${r.titulo}: ${e.error}`);
      } catch (e) {
        if (e instanceof BloqueoGobpe) throw e;
        resultado.errores++;
        console.warn(`[gobpe] falló ${r.url}:`, (e as Error).message);
      }
    }
  } catch (e) {
    resultado.detenido = (e as Error).message;
    console.error(`[gobpe] detenido: ${resultado.detenido}`);
  }
  return { ...resultado, peticiones };
}

export const _probar = { leerBases, fechasEn, buscarRecientes, aEntrada, buscarEntidades, listarConvocatoriasEntidad, ES_DEL_SECTOR };
