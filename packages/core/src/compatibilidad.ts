import { CARRERAS, ORDEN_NIVEL, type NivelClave } from "./catalogos";
import type { RequisitoExtraido, TipoRequisito } from "./requisitos";
import { normalizar, slugify } from "./texto";

/**
 * Motor de compatibilidad CV ↔ convocatoria (híbrido, primera capa: reglas explicables).
 *
 * - Cada criterio produce un estado: cumple · validar · sin_evidencia · no_cumple.
 * - Puntaje 0–100 = promedio ponderado SOLO de los criterios que la oferta permite evaluar.
 * - Topes: si se incumple un requisito OBLIGATORIO, el puntaje no pasa de 49 y la oferta nunca
 *   se presenta como compatible. Si un obligatorio requiere validación o no tiene evidencia, el
 *   tope es 89 (nunca "100 % compatible" sin evidencia).
 * - Carreras afines (misma área) NO se tratan como equivalentes: quedan "por validar".
 */

export type EstadoCriterio = "cumple" | "validar" | "sin_evidencia" | "no_cumple";

export type Criterio = {
  clave: string;
  estado: EstadoCriterio;
  obligatorio: boolean;
  peso: number;
  mensaje: string;
  /** Fragmento literal de la convocatoria que originó el criterio (si lo hay) */
  evidencia?: string | null;
  pagina?: number | null;
  documentoUrl?: string | null;
};

export type ResultadoCompatibilidad = {
  puntaje: number;
  cumpleObligatorios: boolean;
  /** baja = la convocatoria trae pocos datos evaluables */
  confianza: "alta" | "media" | "baja";
  criterios: Criterio[];
};

export type PerfilMatch = {
  nivel: NivelClave | null;
  carreras: string[]; // slugs
  regiones: string[]; // slugs; vacío = cualquier región
  modalidades: string[];
  sectores: string[];
  sueldoMin: number | null;
  experienciaMeses: number | null;
  experienciaPublicaMeses: number | null;
  colegiado: boolean;
  habilitado: boolean;
  /** Habilidades, cursos, certificaciones y licencias en texto libre */
  habilidades: string[];
  cursos: string[];
  certificaciones: string[];
};

export type RequisitoMatch = Pick<
  RequisitoExtraido,
  "tipo" | "obligatoriedad" | "texto" | "meses" | "nivel" | "carreras" | "fragmento" | "pagina" | "documentoUrl"
>;

export type OfertaMatch = {
  nivel: NivelClave;
  carreras: string[]; // slugs (clasificación de la convocatoria)
  regionSlug: string;
  modalidad: string;
  sector: "publica" | "privada";
  sueldo: number | null;
  regimen: string;
  requisitos: RequisitoMatch[];
};

const CREDITO: Record<EstadoCriterio, number> = { cumple: 1, validar: 0.5, sin_evidencia: 0.25, no_cumple: 0 };

const PESOS: Partial<Record<TipoRequisito | "ubicacion" | "modalidad" | "sueldo" | "sector" | "nivel" | "carrera", number>> = {
  carrera: 25,
  nivel: 20,
  experiencia_general: 15,
  experiencia_especifica: 10,
  experiencia_publica: 5,
  colegiatura: 10,
  curso: 6,
  certificacion: 8,
  conocimiento: 5,
  licencia: 8,
  ubicacion: 10,
  modalidad: 4,
  sueldo: 5,
  sector: 3,
};

const areaDe = new Map(CARRERAS.map((c) => [slugify(c.nombre), c.area]));
const padreDe = new Map(CARRERAS.map((c) => [slugify(c.nombre), c.padre ? slugify(c.padre) : null]));
const familia = (slug: string) => padreDe.get(slug) ?? slug;

const VACIAS = new Set(
  "de del la las los el en y o con para por un una al a curso cursos programa especializacion diplomado certificacion certificado conocimiento conocimientos manejo nivel basico intermedio avanzado minimo horas acreditado acreditada deseable".split(
    " ",
  ),
);
const tokens = (s: string) => normalizar(s).split(" ").filter((t) => t.length > 2 && !VACIAS.has(t) && !/^\d+$/.test(t));

/** ¿Algún ítem del perfil cubre la mayoría de las palabras significativas del requisito? */
function evidenciaEn(requisito: string, items: string[]): string | null {
  const req = new Set(tokens(requisito));
  if (!req.size) return null;
  for (const it of items) {
    const ti = new Set(tokens(it));
    const comunes = [...req].filter((t) => ti.has(t)).length;
    if (comunes >= Math.min(2, req.size) && comunes / req.size >= 0.5) return it;
  }
  return null;
}

const fmtMeses = (m: number) => (m % 12 === 0 ? `${m / 12} año${m / 12 > 1 ? "s" : ""}` : `${m} meses`);

export function calcularCompatibilidad(p: PerfilMatch, o: OfertaMatch): ResultadoCompatibilidad {
  const criterios: Criterio[] = [];
  const ev = (r?: RequisitoMatch) => (r ? { evidencia: r.fragmento, pagina: r.pagina, documentoUrl: r.documentoUrl } : {});
  const reqs = (tipo: TipoRequisito) => o.requisitos.filter((r) => r.tipo === tipo);

  // ── Carrera ──
  const formacion = reqs("formacion");
  const carrerasOferta = [...new Set([...formacion.flatMap((r) => r.carreras), ...o.carreras])];
  if (carrerasOferta.length) {
    const rForm = formacion.find((r) => r.carreras.length) ?? formacion[0];
    const obligatorio = rForm ? rForm.obligatoriedad === "obligatorio" : true;
    const exacta = carrerasOferta.find((c) => p.carreras.includes(c));
    const misma = !exacta && carrerasOferta.find((c) => p.carreras.some((u) => familia(u) === familia(c)));
    const afin = !exacta && !misma && carrerasOferta.find((c) => p.carreras.some((u) => areaDe.get(u) && areaDe.get(u) === areaDe.get(c)));
    if (!p.carreras.length) {
      criterios.push({ clave: "carrera", estado: "sin_evidencia", obligatorio, peso: PESOS.carrera!, mensaje: "Agrega tu carrera al perfil para evaluar este requisito.", ...ev(rForm) });
    } else if (exacta) {
      criterios.push({ clave: "carrera", estado: "cumple", obligatorio, peso: PESOS.carrera!, mensaje: "Cumples con la carrera solicitada.", ...ev(rForm) });
    } else if (misma || afin) {
      criterios.push({
        clave: "carrera",
        estado: "validar",
        obligatorio,
        peso: PESOS.carrera!,
        mensaje: "Tu carrera es afín a la solicitada, pero no necesariamente equivalente: revisa en las bases si la aceptan.",
        ...ev(rForm),
      });
    } else {
      criterios.push({ clave: "carrera", estado: "no_cumple", obligatorio, peso: PESOS.carrera!, mensaje: "Tu carrera no figura entre las solicitadas.", ...ev(rForm) });
    }
  }

  // ── Grado académico ──
  const nivelReq = [o.nivel, ...formacion.filter((r) => r.obligatoriedad === "obligatorio").map((r) => r.nivel)]
    .filter((n): n is NivelClave => !!n && n !== "sin_requisito")
    // Si la oferta menciona varios grados ("bachiller o titulado") se exige el MENOR.
    .sort((a, b) => ORDEN_NIVEL[a] - ORDEN_NIVEL[b])[0];
  if (nivelReq) {
    const rNivel = formacion.find((r) => r.nivel === nivelReq);
    if (!p.nivel) {
      criterios.push({ clave: "nivel", estado: "sin_evidencia", obligatorio: true, peso: PESOS.nivel!, mensaje: "Indica tu grado académico en el perfil.", ...ev(rNivel) });
    } else if (nivelReq === "estudiante" && ORDEN_NIVEL[p.nivel] >= ORDEN_NIVEL.bachiller) {
      criterios.push({ clave: "nivel", estado: "validar", obligatorio: true, peso: PESOS.nivel!, mensaje: "La oferta está dirigida a estudiantes: verifica si aceptan tu condición actual.", ...ev(rNivel) });
    } else if (ORDEN_NIVEL[p.nivel] >= ORDEN_NIVEL[nivelReq]) {
      criterios.push({ clave: "nivel", estado: "cumple", obligatorio: true, peso: PESOS.nivel!, mensaje: "Cumples con el grado académico solicitado.", ...ev(rNivel) });
    } else {
      criterios.push({ clave: "nivel", estado: "no_cumple", obligatorio: true, peso: PESOS.nivel!, mensaje: "Tu grado académico es menor al solicitado.", ...ev(rNivel) });
    }
  }

  // ── Experiencia ──
  for (const [tipo, etiqueta, tiene] of [
    ["experiencia_general", "experiencia general", p.experienciaMeses],
    ["experiencia_publica", "experiencia en el sector público", p.experienciaPublicaMeses],
  ] as const) {
    const r = reqs(tipo)
      .filter((x) => x.meses)
      .sort((a, b) => b.meses! - a.meses!)[0];
    if (!r) continue;
    const obligatorio = r.obligatoriedad === "obligatorio";
    const estado: EstadoCriterio = tiene == null ? "sin_evidencia" : tiene >= r.meses! ? "cumple" : "no_cumple";
    const mensaje =
      estado === "cumple"
        ? `Cumples con la ${etiqueta} (${fmtMeses(r.meses!)}).`
        : estado === "no_cumple"
          ? `Se piden ${fmtMeses(r.meses!)} de ${etiqueta}; registras ${fmtMeses(tiene!)}.`
          : `Registra tu ${etiqueta} para evaluar este requisito (${fmtMeses(r.meses!)}).`;
    criterios.push({ clave: tipo, estado, obligatorio, peso: PESOS[tipo]!, mensaje, ...ev(r) });
  }
  const esp = reqs("experiencia_especifica").sort((a, b) => (b.meses ?? 0) - (a.meses ?? 0))[0];
  if (esp) {
    const obligatorio = esp.obligatoriedad === "obligatorio";
    // La experiencia específica depende de la función: no se puede afirmar sin revisión humana.
    const insuficiente = esp.meses && p.experienciaMeses != null && p.experienciaMeses < esp.meses;
    criterios.push({
      clave: "experiencia_especifica",
      estado: insuficiente ? "no_cumple" : "validar",
      obligatorio,
      peso: PESOS.experiencia_especifica!,
      mensaje: insuficiente
        ? `Se piden ${fmtMeses(esp.meses!)} de experiencia específica y tu experiencia total es menor.`
        : "Tu experiencia específica necesita validación: compárala con la función exigida en las bases.",
      ...ev(esp),
    });
  }

  // ── Colegiatura y habilitación ──
  const col = reqs("colegiatura")[0];
  if (col) {
    const pideHabilitacion = /habilit/.test(normalizar(col.fragmento));
    const ok = p.colegiado && (!pideHabilitacion || p.habilitado);
    criterios.push({
      clave: "colegiatura",
      estado: ok ? "cumple" : "no_cumple",
      obligatorio: col.obligatoriedad === "obligatorio",
      peso: PESOS.colegiatura!,
      mensaje: ok
        ? "Cumples con la colegiatura" + (pideHabilitacion ? " y habilitación." : ".")
        : pideHabilitacion
          ? "La convocatoria exige colegiatura habilitada."
          : "La convocatoria exige colegiatura.",
      ...ev(col),
    });
  }

  // ── Cursos, certificaciones, conocimientos y licencias ──
  const fuentes: Partial<Record<TipoRequisito, { items: string[]; nombre: string }>> = {
    curso: { items: [...p.cursos, ...p.certificaciones], nombre: "del curso o especialización requerido" },
    certificacion: { items: [...p.certificaciones, ...p.cursos], nombre: "de la certificación requerida" },
    conocimiento: { items: [...p.habilidades, ...p.cursos, ...p.certificaciones], nombre: "del conocimiento requerido" },
    licencia: { items: [...p.certificaciones, ...p.habilidades], nombre: "de la licencia requerida" },
  };
  for (const tipo of ["curso", "certificacion", "conocimiento", "licencia"] as const) {
    const lista = reqs(tipo).slice(0, 4);
    for (const [i, r] of lista.entries()) {
      const encontrado = evidenciaEn(r.texto, fuentes[tipo]!.items);
      criterios.push({
        clave: `${tipo}_${i}`,
        estado: encontrado ? "cumple" : "sin_evidencia",
        obligatorio: r.obligatoriedad === "obligatorio",
        // El peso del tipo se reparte entre sus requisitos.
        peso: PESOS[tipo]! / lista.length,
        mensaje: encontrado
          ? `Registras evidencia ${fuentes[tipo]!.nombre}: «${encontrado}».`
          : `No se encontró evidencia ${fuentes[tipo]!.nombre}${r.obligatoriedad === "deseable" ? " (deseable)" : ""}.`,
        ...ev(r),
      });
    }
  }

  // ── Afinidad: puesto que no pide tu carrera y exige mucho menos estudio que el tuyo ──
  if (!carrerasOferta.length && p.carreras.length && p.nivel && ORDEN_NIVEL[p.nivel] >= ORDEN_NIVEL.bachiller && ORDEN_NIVEL[o.nivel] <= ORDEN_NIVEL.tecnico) {
    criterios.push({
      clave: "afinidad",
      estado: "validar",
      obligatorio: false,
      peso: 15,
      mensaje: "El puesto no pide tu carrera y exige menos estudios que los tuyos: podría no aprovechar tu perfil.",
    });
  }

  // ── Preferencias (nunca son excluyentes) ──
  if (p.regiones.length) {
    const ok = o.regionSlug === "nacional" || o.modalidad === "remoto" || p.regiones.includes(o.regionSlug);
    criterios.push({
      clave: "ubicacion",
      estado: ok ? "cumple" : "no_cumple",
      obligatorio: false,
      peso: PESOS.ubicacion!,
      mensaje: ok ? "La ubicación coincide con tus preferencias." : "La plaza está fuera de las regiones que elegiste.",
    });
  }
  if (p.modalidades.length) {
    const ok = p.modalidades.includes(o.modalidad);
    criterios.push({ clave: "modalidad", estado: ok ? "cumple" : "no_cumple", obligatorio: false, peso: PESOS.modalidad!, mensaje: ok ? "La modalidad coincide con tu preferencia." : `La modalidad es ${o.modalidad}.` });
  }
  if (p.sueldoMin && o.sueldo) {
    const ok = o.sueldo >= p.sueldoMin;
    criterios.push({
      clave: "sueldo",
      estado: ok ? "cumple" : "no_cumple",
      obligatorio: false,
      peso: PESOS.sueldo!,
      mensaje: ok ? "La remuneración cumple tu expectativa." : `La remuneración (S/ ${o.sueldo.toLocaleString("es-PE")}) es menor a tu expectativa.`,
    });
  }
  if (p.sectores.length) {
    const ok = p.sectores.includes(o.sector);
    criterios.push({ clave: "sector", estado: ok ? "cumple" : "no_cumple", obligatorio: false, peso: PESOS.sector!, mensaje: ok ? "El sector coincide con tu preferencia." : "La oferta es de otro sector." });
  }

  // ── Puntaje ──
  const total = criterios.reduce((s, c) => s + c.peso, 0);
  let puntaje = total ? Math.round((criterios.reduce((s, c) => s + c.peso * CREDITO[c.estado], 0) / total) * 100) : 0;
  const obligatorios = criterios.filter((c) => c.obligatorio);
  const incumple = obligatorios.some((c) => c.estado === "no_cumple");
  const pendiente = obligatorios.some((c) => c.estado === "validar" || c.estado === "sin_evidencia");
  if (incumple) puntaje = Math.min(puntaje, 49);
  else if (pendiente) puntaje = Math.min(puntaje, 89);

  // Sin requisitos legibles, coincidir en región o sueldo no prueba compatibilidad: tope 40.
  // Con poca evidencia (1–2 requisitos), tope 80. Nunca se muestra un 100 % sin requisitos verificados.
  const evaluables = criterios.filter((c) => !["ubicacion", "modalidad", "sueldo", "sector", "afinidad"].includes(c.clave)).length;
  if (evaluables === 0) {
    puntaje = Math.min(puntaje, 40);
    criterios.push({
      clave: "sin_requisitos",
      estado: "sin_evidencia",
      obligatorio: false,
      peso: 0,
      mensaje: "La convocatoria no trae requisitos legibles: revisa las bases antes de postular.",
    });
  } else if (evaluables <= 2) {
    puntaje = Math.min(puntaje, 80);
  }
  return {
    puntaje,
    cumpleObligatorios: !incumple,
    confianza: evaluables >= 3 ? "alta" : evaluables >= 1 ? "media" : "baja",
    criterios: criterios.sort((a, b) => Number(b.obligatorio) - Number(a.obligatorio) || CREDITO[a.estado] - CREDITO[b.estado]),
  };
}
