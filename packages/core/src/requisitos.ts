import { CARRERAS, inferirNivel, type NivelClave } from "./catalogos";
import { contieneTermino, normalizar, slugify } from "./texto";

/**
 * Motor de extracción de requisitos (reglas, sin IA generativa).
 *
 * Principio: un requisito solo existe si hay un fragmento LITERAL del documento que lo dice.
 * El fragmento se guarda tal cual, con su origen (detalle HTML, PDF + página) para que
 * cualquiera pueda verificarlo. Si un dato (meses, grado) no se lee con seguridad, queda vacío.
 */

export type TipoRequisito =
  | "formacion"
  | "experiencia_general"
  | "experiencia_especifica"
  | "experiencia_publica"
  | "colegiatura"
  | "curso"
  | "certificacion"
  | "conocimiento"
  | "licencia"
  | "otro";

export type RequisitoExtraido = {
  tipo: TipoRequisito;
  obligatoriedad: "obligatorio" | "deseable";
  texto: string;
  meses: number | null;
  nivel: NivelClave | null;
  /** Slugs de carreras del catálogo mencionadas en el fragmento */
  carreras: string[];
  origen: "detalle_html" | "pdf" | "manual";
  documentoUrl: string | null;
  pagina: number | null;
  fragmento: string;
};

export type SegmentoFuente = {
  texto: string;
  origen: RequisitoExtraido["origen"];
  documentoUrl?: string | null;
  pagina?: number | null;
};

const NUMEROS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  quince: 15, dieciocho: 18, veinte: 20, veinticuatro: 24, treinta: 30, treintaiseis: 36,
};

/** "dos (02) años", "6 meses", "un (1) año y seis (6) meses" → meses. Toma la PRIMERA cantidad del fragmento. */
export function mesesEn(textoNorm: string): number | null {
  // normalizar() conserva la ñ: "años" llega como "años".
  const palabra = `(?:${Object.keys(NUMEROS).join("|")})\\s*(?:\\d{1,2}\\s*)?`; // "dos (02)" → "dos 02"
  const cantidad = `(\\d{1,2}|${palabra})`;
  const re = new RegExp(`\\b${cantidad}\\s*(a[nñ]os?|meses?)\\b(?:\\s*y\\s*${cantidad}\\s*meses?\\b)?`, "g");
  for (const m of textoNorm.matchAll(re)) {
    const valor = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NUMEROS[s.trim().split(/\s+/)[0]]);
    const n = valor(m[1]);
    if (!n) continue;
    let meses = m[2].startsWith("me") ? n : n * 12;
    if (m[3]) {
      const extra = valor(m[3]);
      if (extra) meses += extra;
    }
    if (meses > 0 && meses <= 480) return meses;
  }
  return null;
}

export function horasEn(textoNorm: string): number | null {
  const m = textoNorm.match(/\b(\d{1,4})\s*(?:horas|hrs|h)\b/);
  return m ? Number(m[1]) : null;
}

export function carrerasEn(textoNorm: string): string[] {
  // Los sinónimos están en masculino ("ingeniero de sistemas"): se unifican las formas femeninas.
  const t = textoNorm.replace(/\bingeniera\b/g, "ingeniero").replace(/\blicenciada\b/g, "licenciado").replace(/\bbachillera\b/g, "bachiller");
  return CARRERAS.filter((c) => c.sinonimos.some((s) => contieneTermino(t, s))).map((c) => slugify(c.nombre));
}

const DESEABLE = /\b(deseable|de preferencia|preferentemente|preferible|valorable|se valorara|plus|no indispensable|opcional)\b/;

const FORMACION =
  // "técnico" solo cuenta como formación en contexto ("título técnico", "técnico en…"), no en "soporte técnico".
  /\b(titulo|titulado|titulada|bachiller|egresad[oa]s?|grado (academico|de)|licenciad[oa]|(titulo|estudios|carrera|egresado|formacion) tecnic[oa]|tecnic[oa] (en|superior|profesional|titulad[oa])|estudiante|estudios (universitarios|superiores|tecnicos|concluidos)|secundaria|maestria|magister|doctorado|universitari[oa]|profesional en|carrera profesional)\b/;
const COLEGIATURA = /\bcolegiad[oa]s?\b|\bcolegiatura\b|\bhabilitad[oa]\b|\bhabilitacion\b/;

/** Tipos de requisito presentes en el fragmento (uno, o dos si combina título + colegiatura). */
function clasificar(n: string): TipoRequisito[] {
  if (/\blicencia de conducir|brevete|licencia [a-c]\s*[iv]+/.test(n)) return ["licencia"];
  // "General: 2 años…" / "Específica: 1 año…" (subrótulos de la experiencia sin repetir la palabra)
  if (/^especifica\b/.test(n) && mesesEn(n)) return ["experiencia_especifica"];
  if (/^general\b/.test(n) && mesesEn(n)) return ["experiencia_general"];
  if (/\bexperiencia\b/.test(n)) {
    if (/\bespecifica\b|\ben el (puesto|cargo)\b|\ben puestos? similares\b|\ben (el|la) (area|materia|funcion)\b|\bfuncion o (la )?materia\b/.test(n)) return ["experiencia_especifica"];
    // "en el sector público y/o privado" es experiencia GENERAL, no pública.
    const publicaOPrivada = /\bpublic[oa]s? y ?o privad[oa]s?\b|\bpublic[oa]s? o privad[oa]s?\b/.test(n);
    if (!publicaOPrivada && /\b(sector|entidad(es)?|administracion|gestion) publica?\b|\bsector publico\b|\bentidades del estado\b/.test(n)) return ["experiencia_publica"];
    return ["experiencia_general"];
  }
  const tipos: TipoRequisito[] = [];
  if (FORMACION.test(n) && !/\bcertificado de\b/.test(n)) tipos.push("formacion");
  if (COLEGIATURA.test(n)) tipos.push("colegiatura");
  if (tipos.length) return tipos;
  if (/\bcertificaci[oó]n\b|\bcertificado (en|de) (?!estudios|trabajo|secundaria)|\bcertificad[oa] (oficial|internacional)\b|\bscrum master\b|\bpmp\b|\bitil\b|\biso \d/.test(n)) return ["certificacion"];
  if (/\b(curso|cursos|diplomado|diplomados|programa de especializacion|especializacion|capacitacion|capacitaciones)\b/.test(n)) return ["curso"];
  if (/\b(conocimiento|conocimientos|manejo de|dominio de|ofimatica|office|excel|ingles|quechua|aimara|programacion|sql|autocad|sap|siaf|siga)\b/.test(n)) return ["conocimiento"];
  return [];
}

/** Divide un bloque en fragmentos tipo viñeta/oración sin reescribir su contenido. */
export function fragmentos(texto: string): string[] {
  return texto
    .replace(/\r/g, "")
    // "Experiencia general: 2 años. Experiencia específica: 1 año" → dos fragmentos.
    .replace(/\s+(?=experiencia (laboral )?espec[ií]fica\b|espec[ií]fica\s*[:–-])/gi, "\n")
    .split(/\n+|\s*[•▪●◦✓✔➢►]\s*|\s+(?=\b[a-h]\)\s)|\s+(?=\d{1,2}\.\s+[A-ZÁÉÍÓÚ])|;\s+|(?<=[a-záéíóú)])\.\s+(?=[A-ZÁÉÍÓÚ])/)
    // Quita viñetas y símbolos iniciales ("⮚ Egresado…", "- Título…") sin tocar el contenido.
    .map((s) =>
      s
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^[^\p{L}\p{N}(¿]+/u, "")
        .replace(/^\d{1,2}[.)]?\s+(?=\p{Lu})/u, ""), // numeración de rótulos: "2 EXPERIENCIA…"
    )
    .filter((s) => s.length >= 8 && s.length <= 400);
}

/**
 * Recorta el texto de una página de PDF a la sección del perfil/requisitos del puesto.
 * Si la página no tiene ese encabezado devuelve "" (precisión antes que cobertura: las demás
 * páginas de las bases explican reglas del proceso, no requisitos).
 */
export function seccionPerfil(texto: string): string {
  const t = unirLineasPdf(texto);
  const i = t.search(/perfil del puesto|requisitos m[ií]nimos|requisitos del puesto|perfil requerido|requisitos para el puesto|formaci[oó]n acad[eé]mica,? grado/i);
  if (i < 0) return "";
  const resto = t.slice(i);
  const fin = resto.slice(30).search(/caracter[ií]sticas del puesto|condiciones esenciales|funciones del puesto|principales funciones|cronograma|etapas del proceso|de la evaluaci[oó]n|bonificaci[oó]n/i);
  return fin > 0 ? resto.slice(0, fin + 30) : resto.slice(0, 5000);
}

/**
 * El texto de un PDF llega cortado por líneas de la maqueta. Une una línea con la siguiente
 * cuando la oración claramente continúa (termina sin puntuación y la siguiente empieza en minúscula).
 */
export function unirLineasPdf(texto: string): string {
  return texto.replace(/([^\n.:;])\n(?=[a-záéíóúñ(,])/g, "$1 ");
}

const ROTULO = new Set(
  "experiencia laboral general especifica conocimientos conocimiento formacion academica cursos curso requisitos requisito minimos perfil del puesto cargo para de la el y o competencias especializacion programas certificaciones certificacion colegiatura habilitacion profesional grado nivel estudios estudio tecnicos principales otros cantidad tiempo detalle a b c d e".split(
    " ",
  ),
);

/**
 * Descarta lo que se parece a un requisito pero no lo es: títulos de sección sin contenido,
 * casillas de formulario ("Colegiatura SI NO x": el orden del texto del PDF no dice cuál está
 * marcada), citas de normas e instrucciones del formato.
 */
export function noEsRequisito(original: string, n: string): boolean {
  const t = original.trim();
  if (/:\s*$/.test(t)) return true; // rótulo: "Formación académica, grado académico y/o nivel de estudios:"
  if (/\bsi\s+no\b/.test(n) || /\(\s*x?\s*\)|☐|☑|☒|□|■/.test(t)) return true; // casillas
  if (/\b(ley|decreto|resolucion|reglamento|articulo|directiva|d leg|dleg)\b/.test(n)) return true;
  if (/\b(requeridos para el puesto|no requiere documentacion|documentacion sustentatoria|sustentar(a|an)? con|se acredita|indicar|marque|especificar|llenar|anexo n?\s*\d)\b/.test(n)) return true;
  // Explicaciones de las bases, no requisitos del puesto.
  if (/\b(se refiere|se evalua|se evaluara|el postulante|los postulantes|la postulante|en caso de|califica|puntaje|en la etapa|precise la fecha|apoyo tecnico|descarga)\b/.test(n)) return true;
  // "Experiencia general: No aplica" → no hay requisito; "Debe acreditarse con…" → instrucción de sustento.
  if (/\b(no aplica|no requiere|no se requiere|n a)\s*$|\b(debe acreditarse|deberan acreditarse|acreditarse con|se acreditara)\b/.test(n)) return true;
  // Notas al pie e instrucciones de sustento ("(**) Los requisitos… deberán…", "Presentar constancia…").
  if (/^\(\s*\*/.test(t) || /\b(deberan|debera|debe ser|debe tener|deben ser|acreditad[oa]s? unicamente|presentar|se contabilizara|variaciones de denominacion|en caso que|para los casos|constancia de)\b/.test(n)) return true;
  if (/\b(copia (de|del)|es el tiempo|cuando supera|a razon de|se podra|se consideraran|solo se considera|en el caso de)\b/.test(n)) return true;
  // Título suelto ("CONOCIMIENTOS", "Experiencia laboral"): solo palabras de rótulo, sin dato concreto.
  const palabras = n.split(" ").filter(Boolean);
  if (palabras.every((p) => ROTULO.has(p))) return true;
  return false;
}

export function extraerRequisitos(segmentos: SegmentoFuente[]): RequisitoExtraido[] {
  const salida: RequisitoExtraido[] = [];
  const vistos = new Set<string>();
  for (const seg of segmentos) {
    for (const frag of fragmentos(seg.texto)) {
      // "Formación: …" (etiqueta puesta por los adaptadores) no forma parte del fragmento original.
      const sinEtiqueta = frag.replace(/^(Formación|Experiencia|Especialización|Conocimientos|Competencias|Requisitos|Carreras|Nivel académico)\s*:\s*/i, "");
      const etiqueta = frag.slice(0, frag.length - sinEtiqueta.length).toLowerCase();
      const n = normalizar(sinEtiqueta);
      if (/^competencias/.test(etiqueta)) continue; // competencias blandas: no son verificables
      if (noEsRequisito(sinEtiqueta, n)) continue;
      const tipos = clasificar(n);
      const et = normalizar(etiqueta);
      if (!tipos.length && /^(formacion|carreras|nivel academico)/.test(et)) tipos.push("formacion");
      if (!tipos.length && /^especializacion/.test(et)) tipos.push("curso");
      if (!tipos.length && /^conocimientos/.test(et)) tipos.push("conocimiento");
      for (const tipo of tipos) {
      const clave = `${tipo}|${n}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);

      const carreras = tipo === "formacion" ? carrerasEn(n) : [];
      const nivel = tipo === "formacion" ? inferirNivel(n) : null;
      salida.push({
        tipo,
        obligatoriedad: DESEABLE.test(n) ? "deseable" : "obligatorio",
        texto: sinEtiqueta.charAt(0).toUpperCase() + sinEtiqueta.slice(1),
        meses: tipo.startsWith("experiencia") ? mesesEn(n) : null,
        nivel: nivel && nivel !== "sin_requisito" ? nivel : null,
        carreras,
        origen: seg.origen,
        documentoUrl: seg.documentoUrl ?? null,
        pagina: seg.pagina ?? null,
        fragmento: sinEtiqueta.slice(0, 300),
      });
      }
    }
  }
  return salida;
}
