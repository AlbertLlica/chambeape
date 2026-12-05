import { ORDEN_NIVEL, type NivelClave } from "./catalogos";
import { normalizar } from "./texto";

/**
 * Job Reliability Engine: señales de publicaciones sospechosas o inconsistentes.
 * Son avisos para el usuario, no veredictos: nunca se oculta una convocatoria oficial por esto.
 */

export type Senal = { nivel: "alta" | "media" | "info"; mensaje: string };

export type DatosConfiabilidad = {
  titulo: string;
  resumen: string | null;
  requisitos: string[];
  funciones: string[];
  sueldo: number | null;
  nivel: NivelClave;
  fechaPublicacion: string;
  fechaCierre: string | null;
  fuenteUrl: string;
  fuente: string;
  institucionTipo: "publica" | "privada";
  institucionVerificada: boolean;
  institucionRuc: string | null;
};

const DOMINIOS_OFICIALES = /(^|\.)(gob\.pe|edu\.pe|servir\.gob\.pe|essalud\.gob\.pe|pj\.gob\.pe|mpfn\.gob\.pe|sunat\.gob\.pe)$/;

export function evaluarConfiabilidad(d: DatosConfiabilidad): Senal[] {
  const s: Senal[] = [];
  const texto = normalizar([d.titulo, d.resumen, ...d.requisitos, ...d.funciones].join(" "));

  if (/\b(deposito|depositar|yape|plin|transferencia bancaria|numero de cuenta|pago (de|por) (inscripcion|derecho|evaluacion|capacitacion|uniforme)|costo de inscripcion|abonar)\b/.test(texto)) {
    s.push({ nivel: "alta", mensaje: "La publicación menciona pagos o depósitos. Ninguna empresa seria cobra por postular: verifica con la entidad antes de pagar." });
  }
  if (/\b(ganancias? ilimitadas?|sin experiencia gana|gana desde casa|dinero facil|ingresos? de hasta)\b/.test(texto)) {
    s.push({ nivel: "media", mensaje: "Usa frases típicas de ofertas engañosas (ganancias ilimitadas, dinero fácil)." });
  }
  if (d.sueldo && d.sueldo > 15000 && ORDEN_NIVEL[d.nivel] <= ORDEN_NIVEL.tecnico) {
    s.push({ nivel: "media", mensaje: "La remuneración es inusualmente alta para el nivel de estudios solicitado." });
  }
  if (d.fechaCierre && d.fechaCierre < d.fechaPublicacion) {
    s.push({ nivel: "media", mensaje: "La fecha de cierre es anterior a la de publicación: revisa el cronograma en la fuente oficial." });
  }
  if (d.institucionTipo === "publica") {
    let host = "";
    try {
      host = new URL(d.fuenteUrl).hostname;
    } catch {
      /* URL inválida */
    }
    if (host && !DOMINIOS_OFICIALES.test(host) && d.fuente !== "servir") {
      s.push({ nivel: "info", mensaje: "El enlace no está en un dominio oficial del Estado (.gob.pe): confirma la convocatoria en la web de la entidad o en Talento Perú." });
    }
  } else if (!d.institucionVerificada && !d.institucionRuc && d.fuente !== "getonbrd") {
    s.push({ nivel: "info", mensaje: "Empresa sin RUC verificado por nosotros. Investiga a la empresa antes de enviar datos personales." });
  }
  if (/\b(whatsapp|wsp)\b/.test(texto) && /@(gmail|hotmail|outlook|yahoo)\./i.test([d.resumen, ...d.requisitos].join(" "))) {
    s.push({ nivel: "info", mensaje: "El contacto es solo por WhatsApp o correo personal." });
  }
  return s;
}
