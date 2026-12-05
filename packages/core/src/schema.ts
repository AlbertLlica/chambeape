import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const tipoInstitucion = pgEnum("tipo_institucion", ["publica", "privada"]);
export const regimen = pgEnum("regimen", ["cas", "d276", "d728", "practicas", "privado", "otro"]);
export const nivel = pgEnum("nivel", [
  "secundaria",
  "tecnico",
  "estudiante",
  "egresado",
  "bachiller",
  "titulado",
  "maestria",
  "sin_requisito",
]);
export const estadoConvocatoria = pgEnum("estado_convocatoria", [
  "borrador",
  "publicada",
  "vencida",
  "cancelada",
]);
export const modalidad = pgEnum("modalidad", ["presencial", "remoto", "hibrido"]);
export const frecuencia = pgEnum("frecuencia", ["diaria", "semanal"]);

export const regiones = pgTable("regiones", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  slug: text("slug").notNull().unique(),
  orden: integer("orden").notNull().default(0),
});

/** Provincias y distritos del catálogo de ubigeo del INEI (packages/core/datos/ubigeo.csv). */
export const provincias = pgTable(
  "provincias",
  {
    id: serial("id").primaryKey(),
    ubigeo: text("ubigeo").notNull().unique(), // 4 dígitos
    nombre: text("nombre").notNull(),
    slug: text("slug").notNull(),
    regionId: integer("region_id")
      .notNull()
      .references(() => regiones.id),
  },
  (t) => [index("prov_region_idx").on(t.regionId), uniqueIndex("prov_region_slug_uq").on(t.regionId, t.slug)],
);

export const distritos = pgTable(
  "distritos",
  {
    id: serial("id").primaryKey(),
    ubigeo: text("ubigeo").notNull().unique(), // 6 dígitos
    nombre: text("nombre").notNull(),
    slug: text("slug").notNull(),
    provinciaId: integer("provincia_id")
      .notNull()
      .references(() => provincias.id),
  },
  (t) => [index("dist_prov_idx").on(t.provinciaId)],
);

export const carreras = pgTable("carreras", {
  id: serial("id").primaryKey(),
  nombre: text("nombre").notNull(),
  slug: text("slug").notNull().unique(),
  /** Términos normalizados (sin tildes, minúsculas) que identifican la carrera en un texto */
  sinonimos: text("sinonimos").array().notNull().default(sql`'{}'::text[]`),
  /** Gran área (taxonomía de 2 niveles: área → carrera). Carreras de la misma área son "afines", no equivalentes. */
  area: text("area"),
  /** Especialidad de otra carrera (p. ej. Ciberseguridad → Ingeniería de Sistemas). */
  padreId: integer("padre_id"),
});

export const instituciones = pgTable(
  "instituciones",
  {
    id: serial("id").primaryKey(),
    nombre: text("nombre").notNull(),
    slug: text("slug").notNull().unique(),
    siglas: text("siglas"),
    tipo: tipoInstitucion("tipo").notNull().default("publica"),
    regionId: integer("region_id").references(() => regiones.id),
    logoUrl: text("logo_url"),
    web: text("web"),
    ruc: text("ruc"),
    verificada: boolean("verificada").notNull().default(false),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("inst_region_idx").on(t.regionId)],
);

export type Documento = { titulo: string; url: string };
export type Etapa = { nombre: string; fecha: string | null };

export const convocatorias = pgTable(
  "convocatorias",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    institucionId: integer("institucion_id")
      .notNull()
      .references(() => instituciones.id),
    titulo: text("titulo").notNull(),
    codigoProceso: text("codigo_proceso"),
    regimen: regimen("regimen").notNull().default("otro"),
    nivel: nivel("nivel").notNull().default("sin_requisito"),
    modalidad: modalidad("modalidad").notNull().default("presencial"),
    regionId: integer("region_id")
      .notNull()
      .references(() => regiones.id),
    provinciaId: integer("provincia_id").references(() => provincias.id),
    distritoId: integer("distrito_id").references(() => distritos.id),
    ubicacion: text("ubicacion"),
    /** Sueldo mensual en soles. NULL = no especificado (nunca inventar un valor) */
    sueldo: integer("sueldo"),
    /** Origen de los datos: servir, gobpe, getonbrd, admin, json… (estadísticas y confiabilidad) */
    fuente: text("fuente").notNull().default("manual"),
    /** Última vez que la fuente seguía mostrando la oferta (para cerrar las privadas que desaparecen). */
    vistoEn: timestamp("visto_en", { withTimezone: true }),
    vacantes: integer("vacantes"),
    fechaPublicacion: date("fecha_publicacion", { mode: "string" }).notNull(),
    fechaCierre: date("fecha_cierre", { mode: "string" }),
    estado: estadoConvocatoria("estado").notNull().default("publicada"),
    fuenteUrl: text("fuente_url").notNull(),
    /** Huella para no duplicar la misma convocatoria al reimportar */
    fuenteHash: text("fuente_hash").notNull(),
    resumen: text("resumen"),
    requisitos: jsonb("requisitos").$type<string[]>().notNull().default([]),
    funciones: jsonb("funciones").$type<string[]>().notNull().default([]),
    documentos: jsonb("documentos").$type<Documento[]>().notNull().default([]),
    etapas: jsonb("etapas").$type<Etapa[]>().notNull().default([]),
    destacadoHasta: timestamp("destacado_hasta", { withTimezone: true }),
    clicsSalida: integer("clics_salida").notNull().default(0),
    /** Texto normalizado para búsqueda (lo arma ingesta.ts) */
    busqueda: text("busqueda").notNull().default(""),
    search: tsvector("search").generatedAlwaysAs(sql`to_tsvector('spanish', busqueda)`),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("conv_slug_uq").on(t.slug),
    uniqueIndex("conv_hash_uq").on(t.fuenteHash),
    index("conv_estado_cierre_idx").on(t.estado, t.fechaCierre),
    index("conv_region_idx").on(t.regionId, t.estado),
    index("conv_inst_idx").on(t.institucionId),
    index("conv_creado_idx").on(t.creadoEn),
    index("conv_search_idx").using("gin", t.search),
    // Acelera el ILIKE '%texto%' del buscador y la búsqueda tolerante a errores (requiere pg_trgm).
    index("conv_busqueda_trgm_idx").using("gin", sql`${t.busqueda} gin_trgm_ops`),
    index("conv_provincia_idx").on(t.provinciaId),
    index("conv_fuente_idx").on(t.fuente, t.estado),
  ],
);

export const convocatoriaCarreras = pgTable(
  "convocatoria_carreras",
  {
    convocatoriaId: integer("convocatoria_id")
      .notNull()
      .references(() => convocatorias.id, { onDelete: "cascade" }),
    carreraId: integer("carrera_id")
      .notNull()
      .references(() => carreras.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.convocatoriaId, t.carreraId] }), index("cc_carrera_idx").on(t.carreraId)],
);

export const suscriptores = pgTable(
  "suscriptores",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    token: text("token").notNull().unique(),
    confirmado: boolean("confirmado").notNull().default(false),
    regionId: integer("region_id").references(() => regiones.id),
    carreraId: integer("carrera_id").references(() => carreras.id),
    nivel: nivel("nivel"),
    frecuencia: frecuencia("frecuencia").notNull().default("diaria"),
    ultimoEnvio: timestamp("ultimo_envio", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  // NULLS NOT DISTINCT: "todas las regiones" (NULL) cuenta como un valor para no duplicar alertas
  (t) => [unique("sus_email_filtro_uq").on(t.email, t.regionId, t.carreraId, t.nivel).nullsNotDistinct()],
);

// ───────────────────────── Requisitos, documentos y cambios ─────────────────────────

export const tipoRequisito = pgEnum("tipo_requisito", [
  "formacion", // carrera / grado / título
  "experiencia_general",
  "experiencia_especifica",
  "experiencia_publica",
  "colegiatura", // colegiatura y habilitación
  "curso", // cursos, programas de especialización, diplomados
  "certificacion",
  "conocimiento", // herramientas, idiomas, ofimática
  "licencia", // licencias de conducir u otras habilitaciones
  "otro",
]);
export const obligatoriedad = pgEnum("obligatoriedad", ["obligatorio", "deseable"]);

/**
 * Requisito estructurado de una convocatoria (JobRequirements). Cada fila guarda el fragmento
 * LITERAL de donde salió y, si vino de un PDF, el documento y la página: nada se infiere sin evidencia.
 */
export const requisitos = pgTable(
  "requisitos",
  {
    id: serial("id").primaryKey(),
    convocatoriaId: integer("convocatoria_id")
      .notNull()
      .references(() => convocatorias.id, { onDelete: "cascade" }),
    tipo: tipoRequisito("tipo").notNull(),
    obligatoriedad: obligatoriedad("obligatoriedad").notNull().default("obligatorio"),
    /** Texto del requisito tal como se mostrará */
    texto: text("texto").notNull(),
    /** Experiencia mínima en meses (si el texto la indica) */
    meses: integer("meses"),
    /** Grado mínimo (si el texto lo indica) */
    nivel: nivel("nivel"),
    carreraIds: integer("carrera_ids").array().notNull().default(sql`'{}'::int[]`),
    /** De dónde salió: detalle_html, pdf, manual */
    origen: text("origen").notNull(),
    documentoUrl: text("documento_url"),
    pagina: integer("pagina"),
    fragmento: text("fragmento").notNull(),
  },
  (t) => [index("req_conv_idx").on(t.convocatoriaId)],
);

/** Copia de los documentos originales (bases en PDF) con su texto por página (JobDocuments). */
export const documentosArchivados = pgTable(
  "documentos_archivados",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull().unique(),
    sha256: text("sha256").notNull(),
    /** Clave en el almacén (carpeta local o bucket R2/S3) */
    ruta: text("ruta"),
    bytes: integer("bytes").notNull(),
    paginas: integer("paginas").notNull().default(0),
    /** Texto extraído de cada página (índice 0 = página 1). Vacío si es escaneado. */
    textoPaginas: jsonb("texto_paginas").$type<string[]>().notNull().default([]),
    escaneado: boolean("escaneado").notNull().default(false),
    descargadoEn: timestamp("descargado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("doc_sha_idx").on(t.sha256)],
);

/** Historial de modificaciones de una convocatoria (JobChangeHistory). */
export const cambios = pgTable(
  "cambios",
  {
    id: serial("id").primaryKey(),
    convocatoriaId: integer("convocatoria_id")
      .notNull()
      .references(() => convocatorias.id, { onDelete: "cascade" }),
    /** Campo modificado, o "comunicado" para fe de erratas, prórrogas y comunicados de la entidad */
    campo: text("campo").notNull(),
    antes: jsonb("antes"),
    despues: jsonb("despues"),
    origen: text("origen").notNull(),
    url: text("url"),
    detectadoEn: timestamp("detectado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cambio_conv_idx").on(t.convocatoriaId, t.detectadoEn)],
);

/** Bitácora de cada corrida de las tareas del worker (ScrapingJobs + ScrapingLogs). */
export const ejecuciones = pgTable(
  "ejecuciones",
  {
    id: serial("id").primaryKey(),
    tarea: text("tarea").notNull(),
    inicio: timestamp("inicio", { withTimezone: true }).notNull().defaultNow(),
    fin: timestamp("fin", { withTimezone: true }),
    estado: text("estado").notNull().default("en_curso"), // en_curso | ok | error | detenido
    resumen: jsonb("resumen").$type<Record<string, unknown>>(),
    error: text("error"),
  },
  (t) => [index("ejec_tarea_idx").on(t.tarea, t.inicio)],
);

// ───────────────────────── Usuarios, perfiles y compatibilidad ─────────────────────────

export const usuarios = pgTable("usuarios", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  nombre: text("nombre"),
  /** Consentimiento expreso para tratar el CV (Ley 29733). Sin él no se procesa ningún CV. */
  consentimientoCvEn: timestamp("consentimiento_cv_en", { withTimezone: true }),
  telegramChatId: text("telegram_chat_id"),
  /** Código de un solo uso para vincular Telegram (/start <código>) */
  telegramCodigo: text("telegram_codigo"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  ultimoAcceso: timestamp("ultimo_acceso", { withTimezone: true }),
});

/** Enlaces mágicos de acceso (se guarda solo el hash del token). */
export const accesos = pgTable("accesos", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  expira: timestamp("expira", { withTimezone: true }).notNull(),
  usado: boolean("usado").notNull().default(false),
});

export const sesiones = pgTable(
  "sesiones",
  {
    tokenHash: text("token_hash").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    expira: timestamp("expira", { withTimezone: true }).notNull(),
  },
  (t) => [index("ses_usuario_idx").on(t.usuarioId)],
);

/** Perfil profesional y preferencias (UserProfiles). Los valores los confirma el usuario. */
export const perfiles = pgTable("perfiles", {
  usuarioId: integer("usuario_id")
    .primaryKey()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  nivel: nivel("nivel"),
  carreraIds: integer("carrera_ids").array().notNull().default(sql`'{}'::int[]`),
  regionIds: integer("region_ids").array().notNull().default(sql`'{}'::int[]`),
  modalidades: text("modalidades").array().notNull().default(sql`'{}'::text[]`),
  /** publica / privada; vacío = ambos */
  sectores: text("sectores").array().notNull().default(sql`'{}'::text[]`),
  sueldoMin: integer("sueldo_min"),
  experienciaMeses: integer("experiencia_meses"),
  experienciaPublicaMeses: integer("experiencia_publica_meses"),
  colegiado: boolean("colegiado").notNull().default(false),
  habilitado: boolean("habilitado").notNull().default(false),
  /** Habilidades, herramientas y palabras clave (normalizadas) */
  habilidades: text("habilidades").array().notNull().default(sql`'{}'::text[]`),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const tipoItemPerfil = pgEnum("tipo_item_perfil", ["formacion", "experiencia", "curso", "certificacion"]);

/** Formación, experiencia, cursos y certificaciones del usuario (Education, ProfessionalExperience, Certifications). */
export const perfilItems = pgTable(
  "perfil_items",
  {
    id: serial("id").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    tipo: tipoItemPerfil("tipo").notNull(),
    titulo: text("titulo").notNull(),
    institucion: text("institucion"),
    carreraId: integer("carrera_id").references(() => carreras.id),
    nivel: nivel("nivel"),
    inicio: date("inicio", { mode: "string" }),
    fin: date("fin", { mode: "string" }),
    sectorPublico: boolean("sector_publico").notNull().default(false),
    horas: integer("horas"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pitem_usuario_idx").on(t.usuarioId, t.tipo)],
);

/**
 * CV subido (UserCVs). Por minimización de datos NO se guarda el archivo: solo su huella
 * y el texto extraído, que el usuario puede borrar en cualquier momento.
 */
export const cvs = pgTable("cvs", {
  id: serial("id").primaryKey(),
  usuarioId: integer("usuario_id")
    .notNull()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  nombreArchivo: text("nombre_archivo").notNull(),
  sha256: text("sha256").notNull(),
  texto: text("texto").notNull(),
  sugerencias: jsonb("sugerencias").$type<Record<string, unknown>>(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Resultado del motor de compatibilidad (JobMatches). Se recalcula al cambiar perfil u oferta. */
export const coincidencias = pgTable(
  "coincidencias",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    convocatoriaId: integer("convocatoria_id")
      .notNull()
      .references(() => convocatorias.id, { onDelete: "cascade" }),
    puntaje: integer("puntaje").notNull(),
    cumpleObligatorios: boolean("cumple_obligatorios").notNull(),
    detalle: jsonb("detalle").$type<unknown[]>().notNull().default([]),
    calculadoEn: timestamp("calculado_en", { withTimezone: true }).notNull().defaultNow(),
    notificadoEn: timestamp("notificado_en", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.convocatoriaId] }), index("coin_puntaje_idx").on(t.usuarioId, t.puntaje)],
);

export const estadoSeguimiento = pgEnum("estado_seguimiento", [
  "guardada",
  "postulada",
  "en_evaluacion",
  "entrevista",
  "seleccionada",
  "descartada",
]);

/** Ofertas guardadas y seguimiento de postulaciones (SavedJobs + ApplicationTracking). */
export const seguimientos = pgTable(
  "seguimientos",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    convocatoriaId: integer("convocatoria_id")
      .notNull()
      .references(() => convocatorias.id, { onDelete: "cascade" }),
    estado: estadoSeguimiento("estado").notNull().default("guardada"),
    notas: text("notas"),
    avisoCierreEn: timestamp("aviso_cierre_en", { withTimezone: true }),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.convocatoriaId] })],
);

export type FiltrosAlerta = {
  region?: string;
  provincia?: string;
  carrera?: string;
  regimen?: string;
  sector?: "publica" | "privada";
  modalidad?: string;
  nivel?: string;
  sueldoMin?: number;
  palabras?: string[];
  compatibilidadMin?: number;
};

/** Alertas avanzadas de usuarios registrados (JobAlerts). */
export const alertas = pgTable(
  "alertas",
  {
    id: serial("id").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    filtros: jsonb("filtros").$type<FiltrosAlerta>().notNull().default({}),
    canal: text("canal").notNull().default("email"), // email | telegram
    activa: boolean("activa").notNull().default(true),
    ultimoEnvio: timestamp("ultimo_envio", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("alerta_usuario_idx").on(t.usuarioId)],
);

export type Convocatoria = typeof convocatorias.$inferSelect;
export type Region = typeof regiones.$inferSelect;
export type Carrera = typeof carreras.$inferSelect;
export type Institucion = typeof instituciones.$inferSelect;
