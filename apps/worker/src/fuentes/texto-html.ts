/** Utilidades para leer HTML de portales del Estado (codificaciones mezcladas, todo en MAYÚSCULAS, etc.). */

/**
 * Decodifica una respuesta que puede venir en UTF-8, en ISO-8859-1 o mezclada
 * (plantilla en Latin-1 con datos en UTF-8, como en Talento Perú).
 */
export function decodificar(buf: ArrayBuffer): string {
  const bytes = Buffer.from(buf);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Latin-1 real (no windows-1252) y luego se reparan las secuencias que eran UTF-8.
    return bytes
      .toString("latin1")
      .replace(/[Â-ô][\u0080-¿]{1,3}/g, (m) => {
        try {
          return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(m, "latin1"));
        } catch {
          return m;
        }
      });
  }
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ntilde: "ñ", Ntilde: "Ñ" };

export function textoPlano(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n] ?? (/^[aeiou]acute$/i.test(n) ? acento(n) : m))
    .replace(/¿\s/g, "• ") // SERVIR usa "¿" donde el original tenía viñetas
    .replace(/\bN\s*[°ºØø]\s*/g, "N.° ")
    .replace(/\s+/g, " ")
    .trim();
}

function acento(n: string) {
  const mapa: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
  const v = mapa[n[0].toLowerCase()];
  return n[0] === n[0].toUpperCase() ? v.toUpperCase() : v;
}

/** Siglas y numerales que deben seguir en mayúsculas al cambiar el formato. */
const SIGLAS = new Set(
  (
    "UGEL DRE DREL GRE INACAL SUNAT ESSALUD SIS MINSA DIRESA GERESA DIRIS SERVIR MPFN ONP SUNARP SUNAFIL RENIEC INEI " +
    "OSINERGMIN OEFA SENASA PNP FAP SBS BCRP MEF MINEDU MIDIS MTPE MIMP MINAM MINAGRI MIDAGRI MINEM MTC MVCS MININTER MINDEF " +
    "MINJUSDH MINCETUR PRODUCE PRONABEC SEDAPAL UNI UNMSM IPD INPE OSIPTEL SUNEDU INDECOPI OSCE OECE PCM JNE ONPE CEM SUNASS " +
    "ANA SERFOR SERNANP INGEMMET IGP SENAMHI CONCYTEC PRONIED FONCODES QALI WARMA JUNTOS PENSION65 CUNA DEVIDA SUCAMEC " +
    "EPS SAC SA SRL EIRL TI RRHH CAS DL D.L. D.LEG. D.LEG II III IV VI VII VIII IX XI XII XIII XIV XV XVI SIAF SIGA SEACE OCI " +
    "RUC DNI MYPE ODS CITE PJ UE UNSA UNSAAC UNT UNP UNAP UNAS UNC UNH UNCP UNJBG UNAMBA UNASAM UNPRG UNHEVAL UNAC UNFV UNALM"
  ).split(" "),
);

const MENORES = new Set("de del la las los el en y e o u a al para por con sin sobre ante bajo entre hasta desde".split(" "));

function palabra(w: string, i: number, tipoTitulo: boolean): string {
  const limpia = w.replace(/[^\p{L}\p{N}.]/gu, "");
  if (SIGLAS.has(limpia.toUpperCase()) || /^[IVXLC]+$/.test(limpia) && limpia.length > 1 || /\d/.test(limpia) && /[A-Z]/.test(limpia)) {
    return w.toUpperCase();
  }
  const min = w.toLowerCase();
  if (tipoTitulo && i > 0 && MENORES.has(min)) return min;
  if (!tipoTitulo && i > 0) return min;
  return min.replace(/^(\P{L}*)(\p{L})/u, (_, p, l) => p + l.toUpperCase());
}

/** "ASISTENTE EN FUNCION FISCAL" → "Asistente en Funcion Fiscal" (respeta siglas). Solo si viene todo en mayúsculas. */
export function formatoTitulo(s: string): string {
  if (s !== s.toUpperCase()) return s.trim();
  return s
    .trim()
    .split(/\s+/)
    .map((w, i) => w.split("-").map((p, j) => palabra(p, i + j, true)).join("-"))
    .join(" ");
}

/** "EXPERIENCIA LABORAL GENERAL DE 2 AÑOS" → "Experiencia laboral general de 2 años" (respeta siglas). */
export function formatoOracion(s: string): string {
  if (s !== s.toUpperCase()) return s.trim();
  return s.trim().split(/\s+/).map((w, i) => palabra(w, i, false)).join(" ");
}

/** "27/10/2026" → "2026-10-27" */
export function fechaIso(s: string | undefined): string | null {
  const m = s?.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

/** "S/. 3,564.19" → 3564 ; 0 o vacío → null */
export function montoSoles(s: string | undefined): number | null {
  const m = s?.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  const n = m ? Math.round(Number(m[1])) : 0;
  return n > 0 ? n : null;
}

export const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
