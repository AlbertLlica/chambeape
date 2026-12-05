import { sitio } from "@/lib/site";

type Pagina = { titulo: string; descripcion: string; cuerpo: string };

/** Páginas institucionales. AdSense revisa que existan Privacidad, Contacto y Sobre nosotros. */
export const legales = (): Record<string, Pagina> => ({
  nosotros: {
    titulo: `Sobre ${sitio.nombre}`,
    descripcion: `Quiénes somos y cómo trabajamos en ${sitio.nombre}.`,
    cuerpo: `
${sitio.nombre} es un buscador de convocatorias de trabajo y prácticas en el Perú. Reunimos en un solo lugar las oportunidades que publican entidades públicas y empresas privadas, para que encontrarlas no dependa de revisar decenas de páginas cada día.

## Cómo trabajamos

- Revisamos fuentes oficiales y ordenamos cada convocatoria con su región, carrera, sueldo y fecha de cierre.
- Resumimos los requisitos para que sepas rápido si cumples el perfil.
- Enlazamos siempre a la publicación oficial: la postulación se hace directamente con la entidad.

## Lo que no hacemos

No somos una entidad del Estado, no participamos en los procesos de selección y nunca cobramos a los postulantes. Si encuentras un error en una convocatoria, [escríbenos](/contacto).
`,
  },
  contacto: {
    titulo: "Contacto",
    descripcion: `Escríbenos para correcciones, sugerencias o publicidad en ${sitio.nombre}.`,
    cuerpo: `
Escríbenos a **${sitio.email}**. Respondemos en un plazo de 1 a 3 días hábiles.

## ¿Para qué puedes escribirnos?

- Reportar un error o una convocatoria vencida o sospechosa.
- Solicitar la eliminación de tus datos o darte de baja de las alertas.
- Publicar ofertas de tu empresa o consultas comerciales: revisa [Publica tu oferta](/publicar).
`,
  },
  publicar: {
    titulo: "Publica tu oferta de empleo",
    descripcion: "Publica ofertas de trabajo de tu empresa y llega a miles de postulantes en todo el Perú.",
    cuerpo: `
¿Tu empresa busca personal? Publica tu oferta en ${sitio.nombre} y llega a postulantes de todas las regiones del Perú.

## Opciones

- **Publicación estándar**: tu oferta aparece en el buscador, en su región y en las alertas de los usuarios con ese perfil.
- **Publicación destacada**: aparece primero en los listados durante 7 días, con un distintivo visible.
- **Paquetes para reclutamiento masivo**: para campañas de minería, salud, retail o agroindustria.

Escríbenos a **${sitio.email}** con el puesto, región y fechas, y te enviamos una propuesta. Verificamos el RUC de cada empresa antes de publicar para proteger a los postulantes.
`,
  },
  privacidad: {
    titulo: "Política de privacidad",
    descripcion: `Cómo ${sitio.nombre} trata tus datos personales y el uso de cookies.`,
    cuerpo: `
En ${sitio.nombre} respetamos tu privacidad y tratamos tus datos conforme a la Ley N.º 29733, Ley de Protección de Datos Personales, y su reglamento.

## Datos que recogemos

- **Alertas por correo**: tu correo electrónico y las preferencias de búsqueda que elijas (región, carrera, nivel). Los usamos solo para enviarte las convocatorias que pediste.
- **Cuenta y perfil profesional** (opcional): tu correo, nombre, formación, experiencia, cursos, certificaciones, habilidades y preferencias laborales. Los usamos para calcular tu compatibilidad con cada convocatoria y enviarte las alertas que configures.
- **CV** (opcional y solo con tu autorización expresa): **no guardamos el archivo**. Extraemos su texto para sugerirte datos del perfil, que tú confirmas uno por uno. Puedes borrar el texto del CV cuando quieras, y con ello se revoca la autorización.
- **Telegram** (opcional): el identificador del chat que vinculas, para enviarte alertas.
- **Datos de navegación**: páginas visitadas, dispositivo y ubicación aproximada, a través de cookies de analítica.

No recopilamos datos personales de los postulantes que figuran en las convocatorias ni en sus resultados: solo tratamos la información de las vacantes y la de los usuarios que nos la entregan.

## Finalidad y decisiones automatizadas

El porcentaje de compatibilidad es una **orientación automática** basada en reglas y en los datos que registras; no es una evaluación oficial ni decide nada por ti. Cada resultado explica qué requisito cumples, cuál no y cuál necesita revisión humana.

## Cookies y publicidad

Usamos Google Analytics para medir el uso del sitio y Google AdSense para mostrar anuncios. Google y sus socios pueden usar cookies para mostrar anuncios basados en tus visitas a este y otros sitios. Puedes desactivar la publicidad personalizada en la [configuración de anuncios de Google](https://adssettings.google.com) y obtener más información en [cómo usa Google los datos](https://policies.google.com/technologies/partner-sites).

## Tus derechos

Puedes acceder, rectificar, cancelar u oponerte al tratamiento de tus datos (derechos ARCO) escribiendo a **${sitio.email}**. Desde [tu perfil](/perfil) también puedes **descargar todos tus datos** en un archivo y **eliminar tu cuenta** con toda su información al instante. Cada correo de alertas incluye un enlace para darte de baja.

## Conservación y seguridad

Conservamos tu correo mientras tengas alertas activas y tu perfil mientras mantengas la cuenta. Si una cuenta no se usa durante 24 meses, la eliminamos. Las sesiones usan cookies seguras y en nuestra base de datos solo guardamos huellas cifradas (hash) de los enlaces de acceso. No vendemos ni cedemos tus datos a terceros para fines comerciales. Los proveedores que nos ayudan a operar (envío de correos y alojamiento) solo los tratan por encargo nuestro.
`,
  },
  terminos: {
    titulo: "Términos y condiciones",
    descripcion: `Condiciones de uso de ${sitio.nombre}.`,
    cuerpo: `
Al usar ${sitio.nombre} aceptas estas condiciones.

## Naturaleza del servicio

${sitio.nombre} es un servicio informativo que recopila y organiza convocatorias publicadas por terceros. La información oficial y vinculante es la que publica cada entidad o empresa. Verifica siempre las bases antes de postular.

## Exactitud de la información

Hacemos lo posible por mantener los datos correctos y actualizados, pero pueden existir errores o cambios posteriores a la publicación. ${sitio.nombre} no se responsabiliza por decisiones tomadas solo con base en la información del sitio.

## Uso permitido

No está permitido extraer de forma masiva el contenido del sitio, ni usarlo para enviar spam o publicar ofertas fraudulentas.

## Enlaces externos

El sitio enlaza a webs de terceros sobre las que no tenemos control.

## Contacto

Para cualquier consulta escribe a **${sitio.email}**.
`,
  },
});
