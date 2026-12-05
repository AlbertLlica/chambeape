export type Guia = {
  slug: string;
  titulo: string;
  descripcion: string;
  actualizado: string;
  cuerpo: string;
};

/**
 * Contenido original. Es lo que AdSense evalúa como "contenido de valor":
 * un agregador sin guías propias suele ser rechazado. Añade más guías aquí.
 */
export const GUIAS: Guia[] = [
  {
    slug: "como-postular-a-una-convocatoria-cas",
    titulo: "Cómo postular a una convocatoria CAS paso a paso",
    descripcion: "Qué es el régimen CAS, cómo leer las bases, qué documentos preparar y cómo pasar cada etapa del proceso de selección.",
    actualizado: "2026-10-27",
    cuerpo: `
El **Contrato Administrativo de Servicios (CAS)** es el régimen con el que más entidades públicas contratan personal en el Perú: municipalidades, UGEL, redes de salud, universidades, ministerios y gobiernos regionales. Cada proceso se publica como una "convocatoria" con sus propias bases, plazos y requisitos.

## 1. Lee las bases completas antes de todo

Las bases son el documento oficial del proceso. Ahí encontrarás el perfil del puesto, la remuneración, el cronograma, los documentos obligatorios y la forma de presentación (física, por correo o por plataforma virtual). Revisa especialmente:

- **El perfil del puesto**: formación académica, experiencia general y experiencia específica.
- **El cronograma**: la fecha y hora límite de postulación suelen ser estrictas.
- **El formato de presentación**: algunas entidades piden un solo PDF foliado; otras, un formulario en línea.

## 2. Verifica que cumples el perfil

La evaluación curricular es eliminatoria. Si el perfil pide "título profesional" y solo tienes bachillerato, no pasarás esa etapa. Cuenta tu experiencia con cuidado: la **experiencia específica** es la que tienes en funciones iguales o similares al puesto, o en el sector público, según lo que indiquen las bases.

## 3. Prepara tu CV documentado

Ordena los sustentos en el mismo orden en que los pide la entidad: DNI, grados y títulos, capacitaciones y constancias o certificados de trabajo. Si las bases piden foliar, numera cada hoja. Revisa nuestra [guía para armar tu CV documentado](/guias/como-armar-tu-cv-documentado).

## 4. Completa los anexos y declaraciones juradas

Casi todas las convocatorias piden formatos propios: ficha de postulante y declaraciones juradas (por ejemplo, de no tener antecedentes o impedimentos para contratar con el Estado). Usa siempre los formatos de **esa** convocatoria y fírmalos.

## 5. Postula dentro del plazo y guarda la constancia

Envía tu expediente por el canal indicado y guarda el cargo, el correo enviado o la captura de la confirmación. Si la postulación es por correo, respeta el asunto que pidan las bases.

## 6. Sigue el cronograma

Los resultados de cada etapa (evaluación curricular, evaluación técnica si la hay, entrevista) se publican en la web o en las redes de la entidad en las fechas del cronograma. Si pasas, prepárate para la entrevista repasando las funciones del puesto y la institución.

## Bonificaciones

Muchas bases contemplan bonificaciones en el puntaje final para personas con discapacidad y licenciados de las Fuerzas Armadas, entre otras, siempre que lo acrediten con el documento indicado. Revisa en las bases cuáles aplican y cómo sustentarlas.

**Importante:** postular a una convocatoria pública es gratuito. Si alguien te pide dinero para "asegurarte" el puesto, es una estafa.
`,
  },
  {
    slug: "como-armar-tu-cv-documentado",
    titulo: "Cómo armar tu CV documentado para el sector público",
    descripcion: "Orden recomendado, cómo sustentar experiencia y capacitaciones, foliado y errores que te descalifican en la evaluación curricular.",
    actualizado: "2026-10-27",
    cuerpo: `
El **CV documentado** es tu hoja de vida acompañada de las pruebas de todo lo que declaras. En la evaluación curricular solo cuenta lo que puedes sustentar.

## Orden recomendado

1. Ficha o formato de postulación que exija la entidad.
2. Copia del DNI.
3. Grados y títulos (o constancia de egreso / bachiller, según el perfil).
4. Colegiatura y habilitación, si el puesto la exige.
5. Cursos, diplomados y especializaciones relacionados con el puesto.
6. Constancias y certificados de trabajo, del más reciente al más antiguo.
7. Documentos para bonificaciones, si corresponde.
8. Declaraciones juradas firmadas.

## Cómo sustentar la experiencia

Usa certificados o constancias de trabajo, contratos, órdenes de servicio con su conformidad, o resoluciones de designación. Asegúrate de que se vean claramente **las fechas de inicio y fin** y el **cargo**: sin fechas, la experiencia no se puede contabilizar.

## Errores frecuentes que descalifican

- Presentar fuera de la fecha u hora límite.
- No firmar las declaraciones juradas o usar formatos de otra convocatoria.
- Enviar un PDF ilegible, desordenado o con hojas faltantes.
- No foliar cuando las bases lo exigen.
- Declarar experiencia que no se puede sustentar.

## Consejo práctico

Arma una carpeta digital con todos tus sustentos escaneados en buena calidad. Así, para cada convocatoria solo eliges los documentos que pide el perfil y generas el PDF en minutos. Activa una [alerta gratuita](/alertas) para enterarte apenas salga una convocatoria con tu perfil.
`,
  },
  {
    slug: "practicas-preprofesionales-y-profesionales-en-el-estado",
    titulo: "Prácticas preprofesionales y profesionales en el Estado: cómo funcionan",
    descripcion: "Diferencias entre prácticas preprofesionales y profesionales, quién puede postular, subvención y cómo encontrar convocatorias.",
    actualizado: "2026-10-27",
    cuerpo: `
Las entidades públicas convocan practicantes de forma constante: ministerios, gobiernos regionales, municipalidades, organismos reguladores y el Poder Judicial, entre otras. Es una de las mejores puertas de entrada al sector público.

## Preprofesionales vs. profesionales

- **Prácticas preprofesionales**: para estudiantes universitarios o de institutos que cursan los últimos ciclos de su carrera.
- **Prácticas profesionales**: para egresados que aún no se titulan o que buscan su primera experiencia profesional, dentro del plazo posterior al egreso que fije la normativa y las bases.

## Requisitos habituales

Las bases suelen pedir constancia de estudios o de egreso, carta de presentación del centro de estudios (para preprofesionales), ciclo mínimo o tercio/quinto superior en algunos casos, y conocimientos de ofimática.

## Subvención

Los practicantes reciben una **subvención económica mensual**, no un sueldo. Su monto se indica en cada convocatoria y no debe ser menor al mínimo que fija la normativa vigente para la jornada formativa completa. También corresponde un seguro.

## Cómo encontrar convocatorias

Filtra por [prácticas](/trabajos?regimen=practicas) en nuestro buscador o revisa las convocatorias de tu región. Como las prácticas suelen tener plazos cortos, te recomendamos crear una [alerta](/alertas) para tu carrera.
`,
  },
  {
    slug: "como-detectar-ofertas-de-empleo-falsas",
    titulo: "Cómo detectar ofertas de empleo falsas y estafas laborales",
    descripcion: "Señales de alerta de una oferta de trabajo fraudulenta y cómo verificar que una convocatoria es real.",
    actualizado: "2026-10-27",
    cuerpo: `
Las estafas laborales se aprovechan de la urgencia por conseguir trabajo. Aprender a reconocerlas te protege a ti y a tu dinero.

## Señales de alerta

- **Te piden pago** por "inscripción", "capacitación obligatoria", "uniforme" o "examen médico" antes de contratarte.
- El sueldo es demasiado alto para el puesto y no exige experiencia.
- Te contactan solo por WhatsApp o redes sociales, sin correo corporativo ni dirección verificable.
- Te presionan para decidir "hoy mismo".
- Piden datos bancarios, claves o fotos de tu tarjeta.

## Cómo verificar una convocatoria pública

1. Búscala en la web oficial de la entidad (dominio **gob.pe** o el dominio institucional).
2. Revisa que tenga bases, cronograma y un número o código de proceso.
3. Desconfía de "intermediarios" que prometen asegurarte el puesto.

## Cómo verificar una empresa privada

Busca su RUC en la consulta de SUNAT, revisa su web y redes oficiales y busca opiniones de otros postulantes.

En ChambeaPE enlazamos siempre a la publicación oficial de cada convocatoria. Si ves algo sospechoso, [escríbenos](/contacto) y lo revisamos.
`,
  },
  {
    slug: "como-preparar-la-entrevista-en-el-sector-publico",
    titulo: "Cómo preparar la entrevista personal en un proceso CAS",
    descripcion: "Qué evalúan los comités de selección, preguntas frecuentes y cómo preparar respuestas con ejemplos concretos.",
    actualizado: "2026-10-27",
    cuerpo: `
La entrevista personal suele ser la última etapa del proceso y tiene un peso importante en el puntaje final. El comité busca confirmar que conoces el puesto, la entidad y que tu experiencia es real.

## Qué evalúan

- **Conocimiento del puesto**: funciones descritas en el perfil y normas básicas del área.
- **Conocimiento de la entidad**: qué hace, a quién atiende, cuáles son sus principales servicios.
- **Competencias**: trabajo en equipo, orientación al ciudadano, ética, manejo de presión.

## Preguntas frecuentes

1. ¿Por qué quieres trabajar en esta entidad?
2. Cuéntanos una experiencia en la que resolviste un problema similar a las funciones del puesto.
3. ¿Qué harías si un ciudadano reclama por una demora que no depende de ti?
4. ¿Qué sabes de la normativa que rige esta área?

## Cómo responder

Usa ejemplos concretos: describe la **situación**, lo que **hiciste** y el **resultado**. Mantén respuestas breves y relacionadas con el puesto.

## Antes del día

Revisa la hora y modalidad (presencial o virtual), prueba tu conexión y cámara si es virtual, y ten a mano tu DNI. Llega o conéctate con anticipación.
`,
  },
];

export const getGuia = (slug: string) => GUIAS.find((g) => g.slug === slug);
