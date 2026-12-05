import { normalizar, REGIONES, REGION_NACIONAL, slugRegion } from "@chambea/core";
import {
  buscarDuplicados,
  contarVigentesConDocumento,
  esUrlGenerica,
  guardarConvocatoria,
  idsExternosExistentes,
  importarLote,
  numeroProceso,
  type ConvocatoriaEntrada,
  type ResumenLote,
} from "@chambea/core/ingesta";
import { decodificar, espera, fechaIso, formatoOracion, formatoTitulo, montoSoles, textoPlano } from "./texto-html";

/**
 * Talento Perú (SERVIR): portal oficial donde las entidades públicas difunden sus
 * convocatorias CAS/276/728 y de prácticas. Es una aplicación JSF (PrimeFaces):
 *   - la lista se pagina con un POST AJAX al botón "Sig.",
 *   - el detalle se abre con un POST normal al botón "Ver más" (302 → página de detalle),
 *   - todo dentro de una sesión (cookie + javax.faces.ViewState).
 *
 * Normas de buena conducta: una petición a la vez, pausa entre peticiones,
 * User-Agent identificable y, si el portal bloquea o muestra un desafío anti-bots,
 * se DETIENE (no se intenta evadir).
 */

const BASE = "https://app.servir.gob.pe/DifusionOfertasExterno/faces/consultas/";

export const SECCIONES = {
  empleo: { url: `${BASE}ofertas_laborales.xhtml`, practicas: false },
  practicas: { url: `${BASE}modalidades_formativas.xhtml`, practicas: true },
} as const;
export type Seccion = keyof typeof SECCIONES;

const UA = `Mozilla/5.0 (compatible; ChambeaPE-bot/1.0; +${process.env.SITE_URL ?? "https://chambea.pe"}/contacto)`;

export class BloqueoError extends Error {}

type ItemLista = {
  indice: number;
  boton: string;
  titulo: string;
  entidad: string;
  campos: Record<string, string>;
};

type Detalle = {
  campos: Record<string, string>;
  /** Secciones en viñetas (prácticas): "actividades" → ["…", "…"] */
  listas: Record<string, string[]>;
  etapas: { nombre: string; fecha: string | null; fin: string | null }[];
  enlace: string | null;
  numeroServir: string | null;
};

/** Clave de etiqueta tolerante a tildes/ruido: "Número de Convocatoria:" → "numerodeconvocatoria" */
const clave = (s: string) => normalizar(s).replace(/[^a-z0-9]/g, "");

function pares(html: string): Record<string, string> {
  const r: Record<string, string> = {};
  const re = /class="[^"]*sub-titulo(?:-2)?[^"]*"[^>]*>\s*(?:<p>)?([^<]{1,90}?)(?:<\/p>)?\s*<\/(?:span|div|p)>\s*(?:<br\s*\/?>\s*|<\/div>\s*)*<(?:span|div)[^>]*class="[^"]*detalle-sp[^"]*"[^>]*>([\s\S]*?)<\/(?:span|div)>/g;
  for (const m of html.matchAll(re)) {
    const k = clave(textoPlano(m[1]));
    if (k && !(k in r)) r[k] = textoPlano(m[2]);
  }
  return r;
}

/** Secciones "Título" + <ul><li>…</li></ul> */
function listas(html: string): Record<string, string[]> {
  const r: Record<string, string[]> = {};
  const re = /sub-titulo-2[^"]*"[^>]*>\s*([^<]{2,60}?)\s*<\/span>\s*<\/div>\s*<div[^>]*>\s*<ul[^>]*>([\s\S]*?)<\/ul>/g;
  for (const m of html.matchAll(re)) {
    r[clave(m[1])] = [...m[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((li) => textoPlano(li[1])).filter(Boolean);
  }
  return r;
}

/** Filas del cronograma: Etapa | Fec. Ini. | Fec. Fin */
function cronograma(html: string) {
  const i = html.search(/>\s*Cronograma\s*</);
  if (i < 0) return [];
  const bloque = html.slice(i, i + 6000);
  const re = /sub-titulo"[^>]*>\s*([^<]{3,40}?)\s*<\/div>\s*<div[^>]*detalle-sp[^>]*>([^<]*)<\/div>\s*<div[^>]*detalle-sp[^>]*>([^<]*)<\/div>/g;
  return [...bloque.matchAll(re)].map((m) => ({ nombre: textoPlano(m[1]), fecha: fechaIso(m[2]) ?? fechaIso(m[3]), fin: fechaIso(m[3]) ?? fechaIso(m[2]) }));
}

const buscar = (campos: Record<string, string>, ...prefijos: string[]) =>
  Object.entries(campos).find(([k]) => prefijos.some((p) => k.startsWith(p)))?.[1];

export class SesionServir {
  private cookie = "";
  private viewState = "";
  private formId = "";
  private botonSig = "";
  html = "";
  pagina = 0;
  totalPaginas = 0;
  peticiones = 0;

  constructor(
    readonly seccion: Seccion,
    private pausaMs = Number(process.env.SERVIR_PAUSA_MS ?? 1500),
  ) {}

  private get url() {
    return SECCIONES[this.seccion].url;
  }

  private async pedir(url: string | URL, init: RequestInit = {}): Promise<Response> {
    if (this.peticiones++ > 0) await espera(this.pausaMs);
    const res = await fetch(url, {
      ...init,
      redirect: "manual",
      headers: { "user-agent": UA, "accept-language": "es-PE,es;q=0.9", ...(this.cookie && { cookie: this.cookie }), ...init.headers },
      signal: AbortSignal.timeout(45_000),
    });
    const nuevas = res.headers.getSetCookie().map((c) => c.split(";")[0]);
    if (nuevas.length) {
      const mapa = new Map(this.cookie.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c] as const));
      for (const c of nuevas) mapa.set(c.split("=")[0], c);
      this.cookie = [...mapa.values()].join("; ");
    }
    if (res.status === 403 || res.status === 429 || res.status >= 500) {
      throw new BloqueoError(`SERVIR respondió HTTP ${res.status}`);
    }
    return res;
  }

  private leerEstado(html: string) {
    const vs = html.match(/javax\.faces\.ViewState[^>]*?(?:value="([^"]+)"|><!\[CDATA\[([^\]]+))/);
    if (vs) this.viewState = vs[1] ?? vs[2];
    const pag = html.match(/(\d+) de (\d+)<\/label>/);
    if (pag) {
      this.pagina = Number(pag[1]);
      this.totalPaginas = Number(pag[2]);
    }
  }

  /** Abre la primera página de la lista. */
  async iniciar() {
    const res = await this.pedir(this.url);
    const html = decodificar(await res.arrayBuffer());
    const form = html.match(/<form id="(frm\w+)"[^>]*>(?=[\s\S]*idPnlRepeatPuestos)/);
    const sig = html.match(/<button id="([^"]+)"[^>]*>(?:(?!<\/button>)[\s\S])*?Sig\./);
    if (!form || !sig || !html.includes("idPnlRepeatPuestos")) {
      throw new BloqueoError("La página de SERVIR no tiene el formato esperado (¿cambió el portal o hay un desafío anti-bots?)");
    }
    this.formId = form[1];
    this.botonSig = sig[1];
    this.html = html;
    this.leerEstado(html);
  }

  /** Avanza a la siguiente página. Devuelve false si ya no hay más. */
  async siguiente(): Promise<boolean> {
    if (this.pagina >= this.totalPaginas) return false;
    const anterior = this.pagina;
    const body = new URLSearchParams({
      "javax.faces.partial.ajax": "true",
      "javax.faces.source": this.botonSig,
      "javax.faces.partial.execute": "@all",
      "javax.faces.partial.render": `${this.formId}:mensaje ${this.formId}`,
      [this.botonSig]: this.botonSig,
      [this.formId]: this.formId,
      "javax.faces.ViewState": this.viewState,
    });
    const res = await this.pedir(this.url, {
      method: "POST",
      body,
      headers: {
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        "faces-request": "partial/ajax",
        "x-requested-with": "XMLHttpRequest",
      },
    });
    const xml = decodificar(await res.arrayBuffer());
    this.leerEstado(xml);
    // En recorridos largos la lista se acorta (vencen avisos): quedarse en la última página es el final, no un bloqueo.
    if (this.pagina === anterior && this.pagina >= this.totalPaginas) return false;
    if (this.pagina !== anterior + 1) throw new BloqueoError(`Paginación inesperada (${anterior} → ${this.pagina})`);
    this.html = xml;
    return true;
  }

  /** Ofertas de la página actual (datos de la lista). */
  items(): ItemLista[] {
    const bloques = this.html.split(/class="col-sm-12 cuadro-vacantes"/).slice(1);
    return bloques.flatMap((b) => {
      const boton = b.match(/<button id="([^"]*idPnlRepeatPuestos:(\d+):[^"]+)"[^>]*title="[^"]*Ver m/);
      const titulo = b.match(/titulo-vacante[^>]*>\s*<label>([\s\S]*?)<\/label>/);
      const entidad = b.match(/nombre-entidad[^>]*>([\s\S]*?)<\/div>/);
      if (!boton || !titulo || !entidad) return [];
      return [{ indice: Number(boton[2]), boton: boton[1], titulo: textoPlano(titulo[1]), entidad: textoPlano(entidad[1]), campos: pares(b) }];
    });
  }

  /** Abre el detalle de una oferta de la página actual. */
  async detalle(item: ItemLista): Promise<Detalle> {
    const res = await this.pedir(this.url, {
      method: "POST",
      body: new URLSearchParams({ [this.formId]: this.formId, [item.boton]: "", "javax.faces.ViewState": this.viewState }),
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    const destino = res.headers.get("location");
    if (res.status !== 302 || !destino) throw new BloqueoError(`El detalle no redirigió (HTTP ${res.status})`);
    const html = decodificar(await (await this.pedir(new URL(destino, this.url))).arrayBuffer());
    if (!/sub-titulo/.test(html)) throw new BloqueoError("Detalle sin el formato esperado");
    const enlaces = [...html.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"/g)]
      .map((m) => m[1].trim())
      .filter((u) => !/servir\.gob\.pe|google|facebook\.com\/servir|twitter|youtube|instagram/i.test(u));
    return {
      campos: pares(html),
      listas: listas(html),
      etapas: cronograma(html),
      enlace: enlaces[0] ?? null,
      numeroServir: html.match(/sub-titulo-2">\s*N\D{0,6}(\d{4,})\s*</)?.[1] ?? null,
    };
  }
}

/** Identificador estable a partir de los datos de la lista (antes de abrir el detalle). */
function idExterno(seccion: Seccion, it: ItemLista) {
  const numero = buscar(it.campos, "numerodeconv") ?? "";
  const inicio = buscar(it.campos, "fechainicio", "iniciode") ?? "";
  return `servir:${seccion}:${normalizar(`${it.entidad} ${numero} ${it.titulo} ${inicio}`).replace(/\s+/g, "-").slice(0, 240)}`;
}

const nombreRegion = (d: string | undefined) =>
  d ? ([...REGIONES, REGION_NACIONAL].find((r) => r.slug === slugRegion(d))?.nombre ?? formatoTitulo(d)) : null;

function aEntrada(seccion: Seccion, it: ItemLista, det: Detalle, urlLista: string): ConvocatoriaEntrada {
  const c = { ...it.campos, ...det.campos };
  const [departamento, ...resto] = (buscar(c, "ubicacion") ?? "").split(/\s+-\s+/);
  const ubicacion = resto.length ? formatoTitulo(resto.join(" - ")) : null;
  const numero = buscar(c, "numerodeconv")?.replace(/\s+-\s+(\d+)$/, "-$1");
  const vacantes = Number(buscar(c, "cantidaddevacantes", "numerodevacante")) || null;
  const L = det.listas;
  const lista = (...prefijos: string[]) => Object.entries(L).find(([k]) => prefijos.some((p) => k.startsWith(p)))?.[1] ?? [];
  const beneficios = lista("beneficio");
  const montoLeido =
    montoSoles(buscar(c, "remuneracion", "subvencion", "monto")) ??
    montoSoles(beneficios.find((b) => /subvenci|remunera/i.test(b))?.match(/S\/\.?\s*[\d,.]+/)?.[0]);
  // Montos imposibles para un sueldo mensual (errores de digitación en el origen) → "no especificado".
  const sueldo = montoLeido && montoLeido <= 60000 ? montoLeido : null;
  const inicio = fechaIso(buscar(c, "fechainicio", "iniciode"));
  const fin = fechaIso(buscar(c, "fechafin", "cierrede"));
  // Si hay cronograma, el último día para postular es el fin del reclutamiento (no el fin de la difusión).
  const reclutamiento = det.etapas.find((e) => /reclut|postula|inscrip/i.test(normalizar(e.nombre)));
  const cierre = reclutamiento?.fin ?? reclutamiento?.fecha ?? fin;
  const modalidadPracticas = buscar(c, "tipodemodalidad");

  // Entidad: "INSTITUTO NACIONAL DE CALIDAD - INACAL" → nombre + siglas
  const mEnt = it.entidad.match(/^(.*\S)\s+-\s+([A-Z0-9.]{2,12})$/);
  const institucion = formatoTitulo(mEnt ? mEnt[1] : it.entidad);
  const siglas = mEnt?.[2] ?? null;

  const requisitos: string[] = [];
  const etiquetas: [string[], string][] = [
    [["formacionacademica", "formacion"], "Formación"],
    [["experiencia"], "Experiencia"],
    [["especializacion"], "Especialización"],
    [["conocimiento"], "Conocimientos"],
    [["competencia"], "Competencias"],
    [["requisito"], "Requisitos"],
    [["carrera"], "Carreras"],
    [["ciclo", "gradoacademico", "nivelacademico"], "Nivel académico"],
  ];
  for (const [prefijos, nombre] of etiquetas) {
    const v = buscar(c, ...prefijos);
    if (!v) continue;
    const partes = v.split(/\s*(?:\/\/|•)\s*/).map((p) => formatoOracion(p)).filter((p) => p.length > 2);
    for (const p of partes) requisitos.push(`${nombre}: ${p}`);
  }
  // Prácticas: requisitos en viñetas; las carreras vienen en MAYÚSCULAS y se agrupan en una línea.
  const reqLista = lista("requerimiento", "requisito");
  const carrerasReq = reqLista.filter((x) => x === x.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3}/.test(x)).map(formatoTitulo);
  for (const x of reqLista.filter((x) => !carrerasReq.includes(formatoTitulo(x)))) requisitos.push(formatoOracion(x));
  if (carrerasReq.length) requisitos.push(`Carreras: ${carrerasReq.join(", ")}`);
  for (const x of lista("conocimiento")) requisitos.push(`Conocimientos: ${formatoOracion(x)}`);

  const funciones = [
    ...(buscar(c, "funcion") ?? "").split(/\s*(?:\/\/|•)\s*/),
    ...lista("actividad", "funcion"),
  ]
    .map((p) => formatoOracion(p))
    .filter((p) => p.length > 2);

  const titulo = formatoTitulo(it.titulo).slice(0, 200);
  const regimen = SECCIONES[seccion].practicas ? "practicas" : undefined;
  const formacion = buscar(c, "formacionacademica", "formacion", "carrera");
  const resumen = [
    `${institucion} convoca ${vacantes && vacantes > 1 ? `${vacantes} plazas` : "una plaza"} de ${titulo}`,
    ubicacion || departamento ? ` en ${[ubicacion, nombreRegion(departamento)].filter(Boolean).join(", ")}` : "",
    SECCIONES[seccion].practicas ? ` (${formatoOracion(modalidadPracticas ?? "prácticas")})` : numero ? ` (${numero})` : "",
    ".",
    formacion ? ` Perfil: ${formatoOracion(formacion).replace(/\.$/, "")}.` : "",
    beneficios.length ? ` Beneficios: ${beneficios.map((b) => b.replace(/\.$/, "")).join("; ")}.` : "",
    reclutamiento && cierre
      ? ` Postulación (reclutamiento) hasta el ${cierre.split("-").reverse().join("/")}, según el cronograma publicado.`
      : fin
        ? ` Difusión en Talento Perú hasta el ${fin.split("-").reverse().join("/")}; revisa en las bases el cronograma exacto de postulación.`
        : "",
  ].join("");

  const documentos = [
    ...(det.enlace ? [{ titulo: "Convocatoria en la web de la entidad", url: det.enlace }] : []),
    { titulo: `Talento Perú – SERVIR${det.numeroServir ? ` (aviso N.° ${det.numeroServir})` : ""}`, url: urlLista },
  ];

  return {
    idExterno: idExterno(seccion, it),
    titulo,
    institucion,
    siglas,
    region: departamento || null,
    ubicacion,
    regimen,
    codigoProceso: [numero, det.numeroServir && `Talento Perú N.° ${det.numeroServir}`].filter(Boolean).join(" · ") || null,
    sueldo,
    vacantes,
    fechaPublicacion: inicio,
    fechaCierre: cierre,
    fuenteUrl: det.enlace ?? urlLista,
    resumen,
    requisitos,
    funciones,
    documentos,
    etapas: det.etapas.filter((e) => e.fecha).map((e) => ({ nombre: e.nombre, fecha: e.fecha })),
  };
}

/**
 * Guarda las ofertas de una página. Si una oferta nueva ya entró desde otra fuente
 * (misma entidad y N.° de proceso, p. ej. su publicación en gob.pe), completa esa fila
 * con los datos de SERVIR en lugar de duplicarla.
 */
async function guardarPagina(entradas: ConvocatoriaEntrada[]): Promise<ResumenLote> {
  const r: ResumenLote = { creadas: 0, actualizadas: 0, errores: [], slugs: [] };
  const conocidas = await idsExternosExistentes(entradas.map((e) => e.idExterno!));
  const sueltas: ConvocatoriaEntrada[] = [];
  for (const e of entradas) {
    const otra = conocidas.has(e.idExterno!)
      ? undefined
      : (
          await buscarDuplicados(e.institucion, numeroProceso(e.codigoProceso, e.fechaPublicacion?.slice(0, 4)), e.regimen === "practicas")
        ).find((f) => !f.documentos.some((d) => esUrlGenerica(d.url)));
    if (!otra) {
      sueltas.push(e);
      continue;
    }
    try {
      const g = await guardarConvocatoria(e, { id: otra.id, fusionar: true });
      r.actualizadas++;
      r.slugs.push(g.slug);
    } catch (err) {
      r.errores.push({ indice: entradas.indexOf(e), error: (err as Error).message });
    }
  }
  const resto = await importarLote(sueltas, { fusionar: true });
  return {
    creadas: resto.creadas,
    actualizadas: r.actualizadas + resto.actualizadas,
    errores: [...r.errores, ...resto.errores],
    slugs: [...r.slugs, ...resto.slugs],
  };
}

export type OpcionesServir = {
  seccion: Seccion;
  /** Máximo de páginas a recorrer en esta corrida */
  maxPaginas?: number;
  /** Modo incremental: se detiene tras N páginas seguidas sin novedades (la lista viene de más nueva a más antigua) */
  pararTrasPaginasSinNovedad?: number;
  /** Vuelve a descargar el detalle también de las ya conocidas (corrige cambios de la entidad) */
  refrescar?: boolean;
  alGuardarPagina?: (r: ResumenLote, pagina: number, total: number) => void;
};

/** Recorre SERVIR, abre solo el detalle de las ofertas nuevas y las guarda página por página. */
export async function sincronizarServir(o: OpcionesServir) {
  const s = new SesionServir(o.seccion);
  const urlLista = SECCIONES[o.seccion].url;
  const resultado = { paginas: 0, nuevas: 0, actualizadas: 0, errores: 0, slugs: [] as string[], detenido: null as string | null };
  let sinNovedad = 0;

  try {
    await s.iniciar();
    // Si la BD aún no tiene casi todo lo publicado (primera carga o carga interrumpida),
    // no se corta temprano aunque las primeras páginas ya sean conocidas.
    const publicadas = s.totalPaginas * 10;
    const conocidas = await contarVigentesConDocumento(urlLista);
    const cargaIncompleta = conocidas < publicadas * 0.8;
    if (cargaIncompleta && o.pararTrasPaginasSinNovedad) {
      console.log(`[servir:${o.seccion}] carga incompleta (${conocidas} de ~${publicadas}): se recorren todas las páginas`);
    }
    do {
      resultado.paginas++;
      const items = s.items();
      const existentes = await idsExternosExistentes(items.map((it) => idExterno(o.seccion, it)));
      const nuevos = items.filter((it) => !existentes.has(idExterno(o.seccion, it)));
      const aDescargar = o.refrescar ? items : nuevos;

      const entradas: ConvocatoriaEntrada[] = [];
      for (const it of aDescargar) {
        try {
          entradas.push(aEntrada(o.seccion, it, await s.detalle(it), urlLista));
        } catch (e) {
          if (e instanceof BloqueoError) throw e;
          resultado.errores++;
          console.warn(`[servir] detalle falló (${it.titulo}):`, (e as Error).message);
        }
      }
      const r = await guardarPagina(entradas);
      resultado.nuevas += r.creadas;
      resultado.actualizadas += r.actualizadas;
      resultado.errores += r.errores.length;
      resultado.slugs.push(...r.slugs);
      for (const e of r.errores.slice(0, 3)) console.warn(`[servir] #${e.indice}: ${e.error}`);
      o.alGuardarPagina?.(r, s.pagina, s.totalPaginas);

      sinNovedad = nuevos.length ? 0 : sinNovedad + 1;
      if (!cargaIncompleta && o.pararTrasPaginasSinNovedad && sinNovedad >= o.pararTrasPaginasSinNovedad) break;
      if (o.maxPaginas && resultado.paginas >= o.maxPaginas) break;
    } while (await s.siguiente());
  } catch (e) {
    // Bloqueo o cambio del portal: se detiene sin reintentar. Lo ya guardado se conserva.
    resultado.detenido = (e as Error).message;
    console.error(`[servir:${o.seccion}] detenido en la página ${s.pagina}: ${resultado.detenido}`);
  }
  return { ...resultado, peticiones: s.peticiones, totalPaginas: s.totalPaginas };
}

