import { normalizar, slugify } from "./texto";

export const REGIONES = [
  "Amazonas",
  "Áncash",
  "Apurímac",
  "Arequipa",
  "Ayacucho",
  "Cajamarca",
  "Callao",
  "Cusco",
  "Huancavelica",
  "Huánuco",
  "Ica",
  "Junín",
  "La Libertad",
  "Lambayeque",
  "Lima",
  "Loreto",
  "Madre de Dios",
  "Moquegua",
  "Pasco",
  "Piura",
  "Puno",
  "San Martín",
  "Tacna",
  "Tumbes",
  "Ucayali",
].map((nombre, i) => ({ nombre, slug: slugify(nombre), orden: i + 1 }));

export const REGION_NACIONAL = { nombre: "Nacional / varias regiones", slug: "nacional", orden: 99 };

/** Ciudades y variantes frecuentes → slug de región. Todo normalizado. */
const ALIAS_REGION: Record<string, string> = {
  peru: "nacional",
  nacional: "nacional",
  remoto: "nacional",
  "a nivel nacional": "nacional",
  "varias regiones": "nacional",
  "lima metropolitana": "lima",
  "lima provincias": "lima",
  "lima region": "lima",
  ancash: "ancash",
  huaraz: "ancash",
  chimbote: "ancash",
  abancay: "apurimac",
  andahuaylas: "apurimac",
  huamanga: "ayacucho",
  chachapoyas: "amazonas",
  trujillo: "la-libertad",
  chiclayo: "lambayeque",
  huancayo: "junin",
  iquitos: "loreto",
  pucallpa: "ucayali",
  juliaca: "puno",
  tarapoto: "san-martin",
  moyobamba: "san-martin",
  "puerto maldonado": "madre-de-dios",
  "cerro de pasco": "pasco",
  ilo: "moquegua",
  // Provincias y ciudades → región. Se omiten nombres ambiguos (Santa, Grau, Bolívar, Sucre,
  // La Unión, Concepción, Dos de Mayo, San Marcos, San Miguel…) que aparecen en otros contextos.
  ...Object.fromEntries(
    Object.entries({
      amazonas: "bagua|bongara|condorcanqui|luya|rodriguez de mendoza|utcubamba",
      ancash: "aija|antonio raymondi|carhuaz|carlos fermin fitzcarrald|casma|corongo|huari|huarmey|huaylas|mariscal luzuriaga|ocros|pallasca|pomabamba|recuay|sihuas|yungay",
      apurimac: "antabamba|aymaraes|cotabambas|chincheros",
      arequipa: "camana|caraveli|caylloma|condesuyos|islay|mollendo|chivay",
      ayacucho: "cangallo|huanca sancos|huanta|lucanas|parinacochas|paucar del sara sara|victor fajardo|vilcas huaman|puquio",
      cajamarca: "cajabamba|celendin|chota|contumaza|cutervo|hualgayoc|jaen|san ignacio",
      cusco: "acomayo|anta|calca|canas|canchis|chumbivilcas|espinar|la convencion|paruro|paucartambo|quispicanchi|urubamba|sicuani|quillabamba",
      huancavelica: "acobamba|angaraes|castrovirreyna|churcampa|huaytara|tayacaja",
      huanuco: "ambo|huacaybamba|huamalies|leoncio prado|marañon|pachitea|puerto inca|lauricocha|yarowilca|tingo maria",
      ica: "chincha|nasca|nazca|palpa|pisco",
      junin: "chanchamayo|chupaca|jauja|satipo|tarma|yauli|la oroya",
      "la-libertad": "ascope|chepen|julcan|otuzco|pacasmayo|pataz|sanchez carrion|santiago de chuco|gran chimu|viru|huamachuco",
      lambayeque: "ferreñafe",
      lima: "barranca|cajatambo|canta|cañete|huaral|huarochiri|huaura|oyon|yauyos|huacho",
      loreto: "alto amazonas|datem del marañon|mariscal ramon castilla|maynas|requena|putumayo|yurimaguas",
      "madre-de-dios": "tambopata|manu|tahuamanu",
      moquegua: "general sanchez cerro|mariscal nieto",
      pasco: "daniel alcides carrion|oxapampa",
      piura: "ayabaca|huancabamba|morropon|paita|sechura|sullana|talara",
      puno: "azangaro|carabaya|chucuito|el collao|huancane|lampa|melgar|moho|san antonio de putina|san roman|sandia|yunguyo|ilave",
      "san-martin": "bellavista|el dorado|huallaga|lamas|mariscal caceres|picota|rioja|tocache",
      tacna: "candarave|jorge basadre|tarata",
      tumbes: "contralmirante villar|zarumilla",
      ucayali: "atalaya|coronel portillo|padre abad|purus",
    }).flatMap(([region, lista]) => lista.split("|").map((p) => [p, region])),
  ),
};

export function slugRegion(texto: string | null | undefined): string {
  const n = normalizar(texto);
  if (!n) return "nacional";
  const exacta = REGIONES.find((r) => normalizar(r.nombre) === n);
  if (exacta) return exacta.slug;
  if (ALIAS_REGION[n]) return ALIAS_REGION[n];
  // "Municipalidad de Huancayo - Junín", "Cusco, Perú", etc.
  const dentro = REGIONES.find((r) => ` ${n} `.includes(` ${normalizar(r.nombre)} `));
  if (dentro) return dentro.slug;
  const alias = Object.keys(ALIAS_REGION).find((a) => ` ${n} `.includes(` ${a} `));
  return alias ? ALIAS_REGION[alias] : "nacional";
}

/** Taxonomía de 2 niveles: área → carrera, con especialidades (`padre`). Ver docs/03-modelo-datos.md. */
type CarreraDef = { nombre: string; area: string; padre?: string; sinonimos: string[] };

export const CARRERAS: (CarreraDef & { sinonimos: string[] })[] = (<CarreraDef[]>[
  { nombre: "Administración", area: "Administración y negocios", sinonimos: ["administracion", "administrador", "administracion de empresas"] },
  { nombre: "Contabilidad", area: "Administración y negocios", sinonimos: ["contabilidad", "contador", "contador publico", "ciencias contables"] },
  { nombre: "Economía", area: "Administración y negocios", sinonimos: ["economia", "economista"] },
  { nombre: "Derecho", area: "Ciencias sociales y jurídicas", sinonimos: ["derecho", "abogado", "abogada", "ciencias juridicas"] },
  { nombre: "Ingeniería Civil", area: "Ingeniería y tecnología", sinonimos: ["ingenieria civil", "ingeniero civil"] },
  { nombre: "Ingeniería de Sistemas e Informática", area: "Ingeniería y tecnología", sinonimos: ["ingenieria de sistemas", "ingeniero de sistemas", "ingenieria informatica", "computacion e informatica", "informatica", "ingenieria de software", "tecnologias de la informacion"] },
  { nombre: "Ingeniería Industrial", area: "Ingeniería y tecnología", sinonimos: ["ingenieria industrial", "ingeniero industrial"] },
  { nombre: "Ingeniería Ambiental", area: "Ingeniería y tecnología", sinonimos: ["ingenieria ambiental", "ingeniero ambiental"] },
  { nombre: "Ingeniería Agronómica y Agrícola", area: "Ciencias agrarias", sinonimos: ["agronomia", "ingeniero agronomo", "ingenieria agronomica", "ingenieria agricola", "agroindustrial", "ingenieria agroindustrial"] },
  { nombre: "Ingeniería de Minas y Geología", area: "Ingeniería y tecnología", sinonimos: ["ingenieria de minas", "ingeniero de minas", "geologia", "ingeniero geologo", "metalurgia", "mineria", "minero"] },
  { nombre: "Ingeniería Mecánica y Eléctrica", area: "Ingeniería y tecnología", sinonimos: ["ingenieria mecanica", "ingenieria electrica", "mecanica electrica", "ingeniero electricista", "ingeniero mecanico"] },
  { nombre: "Arquitectura", area: "Arquitectura y diseño", sinonimos: ["arquitectura", "arquitecto"] },
  { nombre: "Medicina", area: "Ciencias de la salud", sinonimos: ["medicina", "medico", "medico cirujano", "medicina humana"] },
  { nombre: "Enfermería", area: "Ciencias de la salud", sinonimos: ["enfermeria", "enfermera", "enfermero", "licenciada en enfermeria"] },
  { nombre: "Técnico en Enfermería", area: "Ciencias de la salud", sinonimos: ["tecnico en enfermeria", "tecnica en enfermeria", "tecnico enfermeria"] },
  { nombre: "Obstetricia", area: "Ciencias de la salud", sinonimos: ["obstetricia", "obstetra"] },
  { nombre: "Odontología", area: "Ciencias de la salud", sinonimos: ["odontologia", "cirujano dentista", "odontologo"] },
  { nombre: "Tecnología Médica", area: "Ciencias de la salud", sinonimos: ["tecnologia medica", "tecnologo medico", "laboratorio clinico", "terapia fisica"] },
  { nombre: "Farmacia", area: "Ciencias de la salud", sinonimos: ["farmacia", "quimico farmaceutico", "tecnico en farmacia"] },
  { nombre: "Nutrición", area: "Ciencias de la salud", sinonimos: ["nutricion", "nutricionista"] },
  { nombre: "Psicología", area: "Ciencias de la salud", sinonimos: ["psicologia", "psicologo", "psicologa"] },
  { nombre: "Trabajo Social", area: "Ciencias sociales y jurídicas", sinonimos: ["trabajo social", "trabajadora social", "asistenta social"] },
  { nombre: "Biología", area: "Ciencias básicas", sinonimos: ["biologia", "biologo"] },
  { nombre: "Educación", area: "Educación", sinonimos: ["educacion", "docente", "profesor", "profesora", "educacion inicial", "educacion primaria", "educacion secundaria", "auxiliar de educacion"] },
  { nombre: "Ciencias de la Comunicación", area: "Ciencias sociales y jurídicas", sinonimos: ["ciencias de la comunicacion", "comunicador", "comunicacion social", "periodismo", "periodista", "relaciones publicas"] },
  { nombre: "Marketing", area: "Administración y negocios", sinonimos: ["marketing", "mercadotecnia", "publicidad"] },
  { nombre: "Estadística", area: "Ciencias básicas", sinonimos: ["estadistica", "estadistico"] },
  { nombre: "Secretariado", area: "Administración y negocios", sinonimos: ["secretariado", "secretaria ejecutiva", "secretaria"] },
  { nombre: "Archivo y Bibliotecología", area: "Ciencias sociales y jurídicas", sinonimos: ["archivistica", "archivo", "bibliotecologia"] },
  { nombre: "Sociología y Antropología", area: "Ciencias sociales y jurídicas", sinonimos: ["sociologia", "antropologia", "ciencias sociales"] },
  { nombre: "Ciencia Política y Gestión Pública", area: "Ciencias sociales y jurídicas", sinonimos: ["ciencia politica", "ciencias politicas", "gestion publica"] },
  { nombre: "Veterinaria y Zootecnia", area: "Ciencias agrarias", sinonimos: ["veterinaria", "medico veterinario", "zootecnia"] },
  { nombre: "Ingeniería Forestal", area: "Ciencias agrarias", sinonimos: ["ingenieria forestal", "forestal"] },
  { nombre: "Ingeniería Química", area: "Ingeniería y tecnología", sinonimos: ["ingenieria quimica", "ingeniero quimico"] },
  { nombre: "Ingeniería Sanitaria", area: "Ingeniería y tecnología", sinonimos: ["ingenieria sanitaria"] },
  { nombre: "Seguridad y Vigilancia", area: "Oficios y servicios", sinonimos: ["vigilante", "vigilancia", "agente de seguridad", "personal de seguridad", "sereno", "serenazgo"] },
  { nombre: "Conductores y Choferes", area: "Oficios y servicios", sinonimos: ["chofer", "conductor", "licencia de conducir"] },
  // Añadidas en la taxonomía v2 (no se renombran las anteriores: sus slugs ya están indexados).
  { nombre: "Ciencias de la Computación", area: "Ingeniería y tecnología", padre: "Ingeniería de Sistemas e Informática", sinonimos: ["ciencias de la computacion", "ciencia de la computacion", "computer science"] },
  { nombre: "Ciencia de Datos", area: "Ingeniería y tecnología", padre: "Ingeniería de Sistemas e Informática", sinonimos: ["ciencia de datos", "data science", "cientifico de datos", "analitica de datos", "data analyst", "analista de datos", "inteligencia de negocios", "business intelligence"] },
  { nombre: "Ciberseguridad", area: "Ingeniería y tecnología", padre: "Ingeniería de Sistemas e Informática", sinonimos: ["ciberseguridad", "seguridad de la informacion", "seguridad informatica", "cybersecurity"] },
  { nombre: "Desarrollo de Software", area: "Ingeniería y tecnología", padre: "Ingeniería de Sistemas e Informática", sinonimos: ["desarrollador", "desarrolladora", "programador", "software engineer", "developer", "full stack", "backend", "frontend", "desarrollo de software"] },
  { nombre: "Ingeniería Electrónica", area: "Ingeniería y tecnología", sinonimos: ["ingenieria electronica", "ingeniero electronico", "electronica"] },
  { nombre: "Ingeniería de Telecomunicaciones", area: "Ingeniería y tecnología", sinonimos: ["ingenieria de telecomunicaciones", "telecomunicaciones", "ingeniero de telecomunicaciones"] },
  { nombre: "Ingeniería Pesquera y Acuicultura", area: "Ciencias agrarias", sinonimos: ["ingenieria pesquera", "acuicultura", "ingeniero pesquero"] },
  { nombre: "Finanzas", area: "Administración y negocios", sinonimos: ["finanzas", "ingenieria financiera", "analista financiero", "banca y finanzas"] },
  { nombre: "Negocios Internacionales", area: "Administración y negocios", sinonimos: ["negocios internacionales", "comercio exterior", "comercio internacional"] },
  { nombre: "Recursos Humanos", area: "Administración y negocios", sinonimos: ["recursos humanos", "gestion del talento", "gestion de personas", "relaciones industriales"] },
  { nombre: "Turismo y Hotelería", area: "Administración y negocios", sinonimos: ["turismo", "hoteleria", "administracion turistica", "guia de turismo"] },
  { nombre: "Diseño Gráfico y Digital", area: "Arquitectura y diseño", sinonimos: ["diseno grafico", "disenador grafico", "diseno digital", "diseno ux", "ux ui", "diseno de interiores"] },
  { nombre: "Física", area: "Ciencias básicas", sinonimos: ["fisica", "fisico", "licenciado en fisica"] },
  { nombre: "Matemáticas", area: "Ciencias básicas", sinonimos: ["matematica", "matematicas", "matematico"] },
  { nombre: "Química", area: "Ciencias básicas", sinonimos: ["quimica", "quimico", "licenciado en quimica"] },
  { nombre: "Educación Física", area: "Educación", padre: "Educación", sinonimos: ["educacion fisica"] },
  { nombre: "Terapia Física y Rehabilitación", area: "Ciencias de la salud", padre: "Tecnología Médica", sinonimos: ["terapia fisica y rehabilitacion", "fisioterapia", "fisioterapeuta"] },
  { nombre: "Limpieza y Mantenimiento", area: "Oficios y servicios", sinonimos: ["personal de limpieza", "auxiliar de limpieza", "operario de limpieza", "limpieza publica", "personal de mantenimiento", "operario de mantenimiento", "trabajador de servicio", "obrero", "jardinero"] },

]).map((c) => ({ ...c, sinonimos: c.sinonimos.map(normalizar) }));

export const carreraSlug = (nombre: string) => slugify(nombre);

export const NIVELES = {
  secundaria: "Secundaria completa",
  tecnico: "Técnico",
  estudiante: "Estudiante",
  egresado: "Egresado",
  bachiller: "Bachiller",
  titulado: "Titulado",
  maestria: "Maestría",
  sin_requisito: "Sin requisito de estudios",
} as const;

export const REGIMENES = {
  cas: "CAS",
  d276: "D.L. 276",
  d728: "D.L. 728",
  practicas: "Prácticas",
  privado: "Empresa privada",
  otro: "Otro",
} as const;

export type NivelClave = keyof typeof NIVELES;
export type RegimenClave = keyof typeof REGIMENES;

/** Deduce el nivel a partir del texto normalizado. Se queda con el requisito más alto mencionado. */
export function inferirNivel(textoNorm: string): NivelClave {
  const t = ` ${textoNorm} `;
  if (/ (maestria|magister) /.test(t)) return "maestria";
  if (/ (titulado|titulada|titulo profesional|colegiado|colegiada|habilitado|habilitada) /.test(t)) return "titulado";
  if (/ bachiller /.test(t)) return "bachiller";
  if (/ egresad[oa]s? /.test(t)) return "egresado";
  if (/ (practicante|practicas|estudiante|estudiantes) /.test(t)) return "estudiante";
  if (/ (tecnico|tecnica|instituto) /.test(t)) return "tecnico";
  if (/ secundaria /.test(t)) return "secundaria";
  return "sin_requisito";
}

export function inferirRegimen(textoNorm: string): RegimenClave {
  const t = ` ${textoNorm} `;
  if (/ (practicas|practicante|practicantes) /.test(t)) return "practicas";
  if (/ (cas|1057) /.test(t)) return "cas";
  if (/ 276 /.test(t)) return "d276";
  if (/ 728 /.test(t)) return "d728";
  return "otro";
}

/** Orden de los grados para comparar "requiere X" con "tiene Y". `sin_requisito` = 0. */
export const ORDEN_NIVEL: Record<NivelClave, number> = {
  sin_requisito: 0,
  secundaria: 1,
  tecnico: 2,
  estudiante: 3,
  egresado: 4,
  bachiller: 5,
  titulado: 6,
  maestria: 7,
};

export const MODALIDADES = { presencial: "Presencial", hibrido: "Híbrido", remoto: "Remoto" } as const;
export type ModalidadClave = keyof typeof MODALIDADES;

export const SECTORES = { publica: "Sector público", privada: "Sector privado" } as const;
