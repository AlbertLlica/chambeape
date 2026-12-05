import { createHash } from "node:crypto";
import { inferirNivel, type NivelClave } from "./catalogos";
import { carrerasEn, fragmentos } from "./requisitos";
import { normalizar } from "./texto";

/**
 * Lectura de CV (PDF o DOCX) → texto → SUGERENCIAS para el perfil.
 * Nada se aplica sin que el usuario lo confirme: el CV es solo un atajo para llenar el perfil.
 */

export const MAX_CV_BYTES = 5 * 1024 * 1024;

/** Un CV real no pasa de unas pocas páginas; más es sospechoso y caro de procesar. */
const MAX_PAGINAS_CV = 30;
/** Tamaño máximo DESCOMPRIMIDO de un DOCX (protege contra "zip bombs"). */
const MAX_DOCX_DESCOMPRIMIDO = 40 * 1024 * 1024;
const MAX_ENTRADAS_DOCX = 2000;
const TIEMPO_MAX_MS = 20_000;

function conTiempoMax<T>(p: Promise<T>, ms = TIEMPO_MAX_MS): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    t = setTimeout(() => rechazar(new Error("Tiempo de lectura agotado")), ms);
  });
  return Promise.race([p, limite]).finally(() => clearTimeout(t));
}

/**
 * Suma los tamaños descomprimidos que declara el directorio central del ZIP. Infinity si el ZIP
 * es inválido, usa ZIP64 o tiene demasiadas entradas (un DOCX normal no los necesita).
 */
export function tamanoDescomprimidoZip(d: Uint8Array): number {
  if (d.length < 22) return Infinity;
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const desde = Math.max(0, d.length - 22 - 65_535);
  for (let i = d.length - 22; i >= desde; i--) {
    if (v.getUint32(i, true) !== 0x06054b50) continue; // fin del directorio central
    const entradas = v.getUint16(i + 10, true);
    if (entradas === 0xffff || entradas > MAX_ENTRADAS_DOCX) return Infinity;
    let p = v.getUint32(i + 16, true);
    let total = 0;
    for (let k = 0; k < entradas; k++) {
      if (p + 46 > d.length || v.getUint32(p, true) !== 0x02014b50) return Infinity;
      const tam = v.getUint32(p + 24, true);
      if (tam === 0xffffffff) return Infinity;
      total += tam;
      p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return total;
  }
  return Infinity;
}

export async function textoDeCv(nombre: string, datos: Uint8Array): Promise<string> {
  if (datos.byteLength > MAX_CV_BYTES) throw new Error("El archivo supera los 5 MB.");
  const n = nombre.toLowerCase();
  // Se decide por el CONTENIDO (firma mágica), no solo por la extensión que manda el cliente.
  const esPdf = datos[0] === 0x25 && datos[1] === 0x50 && datos[2] === 0x44 && datos[3] === 0x46; // %PDF
  const esZip = datos[0] === 0x50 && datos[1] === 0x4b && datos[2] === 0x03 && datos[3] === 0x04; // PK\3\4
  if (esPdf) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await conTiempoMax(getDocumentProxy(datos));
    if (pdf.numPages > MAX_PAGINAS_CV) throw new Error(`El PDF tiene más de ${MAX_PAGINAS_CV} páginas.`);
    const { text } = await conTiempoMax(extractText(pdf, { mergePages: false }));
    return (text as string[]).join("\n");
  }
  if (esZip && n.endsWith(".docx")) {
    if (tamanoDescomprimidoZip(datos) > MAX_DOCX_DESCOMPRIMIDO) throw new Error("DOCX inválido o demasiado grande.");
    const mammoth = await import("mammoth");
    const r = await conTiempoMax(mammoth.extractRawText({ buffer: Buffer.from(datos) }));
    return r.value;
  }
  throw new Error("Formato no admitido: sube un PDF o un DOCX.");
}

export const huellaArchivo = (datos: Uint8Array) => createHash("sha256").update(datos).digest("hex");

export type SugerenciasCv = {
  nivel: NivelClave | null;
  carreras: string[];
  experienciaMeses: number | null;
  experienciaPublicaMeses: number | null;
  colegiado: boolean;
  habilitado: boolean;
  cursos: string[];
  certificaciones: string[];
  habilidades: string[];
  /** Texto legible: qué se detectó y dónde, para que el usuario lo revise */
  notas: string[];
};

const MESES: Record<string, number> = {
  ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7,
  ago: 8, agosto: 8, set: 9, sep: 9, sept: 9, setiembre: 9, septiembre: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12,
};

const HERRAMIENTAS = [
  "excel", "word", "power point", "office", "ofimatica", "power bi", "tableau", "sql", "python", "java", "javascript", "typescript", "react", "node",
  "php", "c#", ".net", "angular", "aws", "azure", "linux", "docker", "git", "autocad", "civil 3d", "revit", "s10", "ms project", "arcgis", "qgis",
  "sap", "siaf", "siga", "seace", "concar", "spss", "stata", "r studio", "ingles", "quechua", "aimara", "portugues",
];

const ENTIDAD_PUBLICA =
  /\b(municipalidad|ministerio|gobierno regional|ugel|direccion regional|diresa|red de salud|hospital|essalud|sunat|sunafil|reniec|poder judicial|ministerio publico|fiscalia|contraloria|servir|osinergmin|osiptel|sunass|ositran|indecopi|universidad nacional|programa nacional|seguro integral|congreso|defensoria|inei|onp|sbs)\b/;

type Rango = { inicio: number; fin: number; linea: string };

/** Rangos "marzo 2019 – junio 2021", "03/2019 - actualidad", "2018 - 2020" → meses absolutos. */
function rangos(texto: string): Rango[] {
  const hoy = new Date();
  const ahora = hoy.getFullYear() * 12 + hoy.getMonth();
  const fechaRe = String.raw`(?:(\d{1,2})\s*[/.-]\s*|([a-z]{3,10})\.?\s*(?:de(?:l)?\s*)?)?((?:19|20)\d{2})`;
  const re = new RegExp(`${fechaRe}\\s*(?:-|–|—|a|al|hasta)\\s*(?:${fechaRe}|(actualidad|presente|la fecha|a la fecha|actual))`, "g");
  const salida: Rango[] = [];
  // Normalización suave: minúsculas y sin tildes, pero conserva "-", "/" y "." de las fechas.
  const suave = (l: string) => l.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
  const lineas = texto.split(/\n+/);
  for (const [i, linea] of lineas.entries()) {
    for (const m of suave(linea).matchAll(re)) {
      const mes = (num?: string, nom?: string) => (num ? Number(num) : nom ? MESES[nom] ?? 1 : 1);
      const ini = Number(m[3]) * 12 + mes(m[1], m[2]) - 1;
      const fin = m[7] ? ahora : Number(m[6]) * 12 + (m[4] || m[5] ? mes(m[4], m[5]) : 12) - 1;
      // El cargo y la entidad suelen ir en la línea anterior a las fechas.
      const contexto = `${lineas[i - 1] ?? ""} ${linea}`.trim().slice(0, 200);
      if (fin >= ini && fin <= ahora + 1 && fin - ini <= 480) salida.push({ inicio: ini, fin, linea: contexto });
    }
  }
  return salida;
}

/** Suma de meses sin contar dos veces los periodos que se superponen. */
export function mesesSinSolapar(rs: Rango[]): number {
  const orden = [...rs].sort((a, b) => a.inicio - b.inicio);
  let total = 0;
  let actual: { i: number; f: number } | null = null;
  for (const r of orden) {
    if (!actual || r.inicio > actual.f) {
      if (actual) total += actual.f - actual.i + 1;
      actual = { i: r.inicio, f: r.fin };
    } else actual.f = Math.max(actual.f, r.fin);
  }
  if (actual) total += actual.f - actual.i + 1;
  return total;
}

/** Corta el texto en la sección cuyo título coincide, hasta el siguiente título conocido. */
function seccion(texto: string, titulo: RegExp): string | null {
  const titulos =
    /\n\s*(formaci[oó]n|educaci[oó]n|estudios|experiencia|cursos|capacitaci[oó]n|certificaciones|habilidades|competencias|idiomas|referencias|datos personales|perfil|logros|conocimientos)[^\n]{0,40}\n/gi;
  const i = texto.search(titulo);
  if (i < 0) return null;
  titulos.lastIndex = i + 5;
  const sig = titulos.exec(texto);
  return texto.slice(i, sig ? sig.index : undefined);
}

export function analizarCv(texto: string): SugerenciasCv {
  const notas: string[] = [];
  const formacion = seccion(texto, /\n?\s*(formaci[oó]n( acad[eé]mica| profesional)?|educaci[oó]n|estudios realizados)\b/i) ?? texto;
  const experiencia = seccion(texto, /\n?\s*experiencia( laboral| profesional)?\b/i) ?? texto;
  const nForm = normalizar(formacion);

  const nivel = inferirNivel(nForm);
  if (nivel !== "sin_requisito") notas.push(`Grado detectado en la sección de formación: ${nivel}.`);
  const carreras = carrerasEn(nForm).slice(0, 4);

  const rs = rangos(experiencia);
  const experienciaMeses = rs.length ? mesesSinSolapar(rs) : null;
  if (experienciaMeses != null) notas.push(`Experiencia calculada a partir de ${rs.length} periodo(s) con fechas; revisa que no incluya estudios.`);
  const publicos = rs.filter((r) => ENTIDAD_PUBLICA.test(normalizar(r.linea)));
  const experienciaPublicaMeses = publicos.length ? mesesSinSolapar(publicos) : rs.length ? 0 : null;

  const nTodo = normalizar(texto);
  const lineas = fragmentos(texto);
  const cursos = lineas.filter((l) => /\b(curso|diplomado|especializaci[oó]n|programa de)\b/i.test(l)).slice(0, 15).map((l) => l.slice(0, 140));
  const certificaciones = lineas
    .filter((l) => /\b(certificaci[oó]n|certificado|licencia de conducir|brevete)\b/i.test(l))
    .slice(0, 15)
    .map((l) => l.slice(0, 140));
  const habilidades = HERRAMIENTAS.filter((h) => ` ${nTodo} `.includes(` ${normalizar(h)} `));

  return {
    nivel: nivel === "sin_requisito" ? null : nivel,
    carreras,
    experienciaMeses,
    experienciaPublicaMeses,
    colegiado: /\b(colegiad[oa]|colegiatura|cip n|cep n|cmp n|cop n|cal n|reg colegio)\b/.test(nTodo),
    habilitado: /\bhabilitad[oa]\b/.test(nTodo),
    cursos,
    certificaciones,
    habilidades,
    notas,
  };
}
