CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."estado_seguimiento" AS ENUM('guardada', 'postulada', 'en_evaluacion', 'entrevista', 'seleccionada', 'descartada');--> statement-breakpoint
CREATE TYPE "public"."obligatoriedad" AS ENUM('obligatorio', 'deseable');--> statement-breakpoint
CREATE TYPE "public"."tipo_item_perfil" AS ENUM('formacion', 'experiencia', 'curso', 'certificacion');--> statement-breakpoint
CREATE TYPE "public"."tipo_requisito" AS ENUM('formacion', 'experiencia_general', 'experiencia_especifica', 'experiencia_publica', 'colegiatura', 'curso', 'certificacion', 'conocimiento', 'licencia', 'otro');--> statement-breakpoint
CREATE TABLE "accesos" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"expira" timestamp with time zone NOT NULL,
	"usado" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alertas" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"filtros" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"canal" text DEFAULT 'email' NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"ultimo_envio" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cambios" (
	"id" serial PRIMARY KEY NOT NULL,
	"convocatoria_id" integer NOT NULL,
	"campo" text NOT NULL,
	"antes" jsonb,
	"despues" jsonb,
	"origen" text NOT NULL,
	"url" text,
	"detectado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coincidencias" (
	"usuario_id" integer NOT NULL,
	"convocatoria_id" integer NOT NULL,
	"puntaje" integer NOT NULL,
	"cumple_obligatorios" boolean NOT NULL,
	"detalle" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"calculado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"notificado_en" timestamp with time zone,
	CONSTRAINT "coincidencias_usuario_id_convocatoria_id_pk" PRIMARY KEY("usuario_id","convocatoria_id")
);
--> statement-breakpoint
CREATE TABLE "cvs" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"nombre_archivo" text NOT NULL,
	"sha256" text NOT NULL,
	"texto" text NOT NULL,
	"sugerencias" jsonb,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "distritos" (
	"id" serial PRIMARY KEY NOT NULL,
	"ubigeo" text NOT NULL,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"provincia_id" integer NOT NULL,
	CONSTRAINT "distritos_ubigeo_unique" UNIQUE("ubigeo")
);
--> statement-breakpoint
CREATE TABLE "documentos_archivados" (
	"id" serial PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"sha256" text NOT NULL,
	"ruta" text,
	"bytes" integer NOT NULL,
	"paginas" integer DEFAULT 0 NOT NULL,
	"texto_paginas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"escaneado" boolean DEFAULT false NOT NULL,
	"descargado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documentos_archivados_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "ejecuciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"tarea" text NOT NULL,
	"inicio" timestamp with time zone DEFAULT now() NOT NULL,
	"fin" timestamp with time zone,
	"estado" text DEFAULT 'en_curso' NOT NULL,
	"resumen" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "perfil_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"tipo" "tipo_item_perfil" NOT NULL,
	"titulo" text NOT NULL,
	"institucion" text,
	"carrera_id" integer,
	"nivel" "nivel",
	"inicio" date,
	"fin" date,
	"sector_publico" boolean DEFAULT false NOT NULL,
	"horas" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "perfiles" (
	"usuario_id" integer PRIMARY KEY NOT NULL,
	"nivel" "nivel",
	"carrera_ids" integer[] DEFAULT '{}'::int[] NOT NULL,
	"region_ids" integer[] DEFAULT '{}'::int[] NOT NULL,
	"modalidades" text[] DEFAULT '{}'::text[] NOT NULL,
	"sectores" text[] DEFAULT '{}'::text[] NOT NULL,
	"sueldo_min" integer,
	"experiencia_meses" integer,
	"experiencia_publica_meses" integer,
	"colegiado" boolean DEFAULT false NOT NULL,
	"habilitado" boolean DEFAULT false NOT NULL,
	"habilidades" text[] DEFAULT '{}'::text[] NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provincias" (
	"id" serial PRIMARY KEY NOT NULL,
	"ubigeo" text NOT NULL,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"region_id" integer NOT NULL,
	CONSTRAINT "provincias_ubigeo_unique" UNIQUE("ubigeo")
);
--> statement-breakpoint
CREATE TABLE "requisitos" (
	"id" serial PRIMARY KEY NOT NULL,
	"convocatoria_id" integer NOT NULL,
	"tipo" "tipo_requisito" NOT NULL,
	"obligatoriedad" "obligatoriedad" DEFAULT 'obligatorio' NOT NULL,
	"texto" text NOT NULL,
	"meses" integer,
	"nivel" "nivel",
	"carrera_ids" integer[] DEFAULT '{}'::int[] NOT NULL,
	"origen" text NOT NULL,
	"documento_url" text,
	"pagina" integer,
	"fragmento" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seguimientos" (
	"usuario_id" integer NOT NULL,
	"convocatoria_id" integer NOT NULL,
	"estado" "estado_seguimiento" DEFAULT 'guardada' NOT NULL,
	"notas" text,
	"aviso_cierre_en" timestamp with time zone,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seguimientos_usuario_id_convocatoria_id_pk" PRIMARY KEY("usuario_id","convocatoria_id")
);
--> statement-breakpoint
CREATE TABLE "sesiones" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"expira" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"nombre" text,
	"consentimiento_cv_en" timestamp with time zone,
	"telegram_chat_id" text,
	"telegram_codigo" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_acceso" timestamp with time zone,
	CONSTRAINT "usuarios_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "carreras" ADD COLUMN "area" text;--> statement-breakpoint
ALTER TABLE "carreras" ADD COLUMN "padre_id" integer;--> statement-breakpoint
ALTER TABLE "convocatorias" ADD COLUMN "provincia_id" integer;--> statement-breakpoint
ALTER TABLE "convocatorias" ADD COLUMN "distrito_id" integer;--> statement-breakpoint
ALTER TABLE "convocatorias" ADD COLUMN "fuente" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "convocatorias" ADD COLUMN "visto_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cambios" ADD CONSTRAINT "cambios_convocatoria_id_convocatorias_id_fk" FOREIGN KEY ("convocatoria_id") REFERENCES "public"."convocatorias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coincidencias" ADD CONSTRAINT "coincidencias_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coincidencias" ADD CONSTRAINT "coincidencias_convocatoria_id_convocatorias_id_fk" FOREIGN KEY ("convocatoria_id") REFERENCES "public"."convocatorias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cvs" ADD CONSTRAINT "cvs_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distritos" ADD CONSTRAINT "distritos_provincia_id_provincias_id_fk" FOREIGN KEY ("provincia_id") REFERENCES "public"."provincias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perfil_items" ADD CONSTRAINT "perfil_items_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perfil_items" ADD CONSTRAINT "perfil_items_carrera_id_carreras_id_fk" FOREIGN KEY ("carrera_id") REFERENCES "public"."carreras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perfiles" ADD CONSTRAINT "perfiles_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provincias" ADD CONSTRAINT "provincias_region_id_regiones_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requisitos" ADD CONSTRAINT "requisitos_convocatoria_id_convocatorias_id_fk" FOREIGN KEY ("convocatoria_id") REFERENCES "public"."convocatorias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_convocatoria_id_convocatorias_id_fk" FOREIGN KEY ("convocatoria_id") REFERENCES "public"."convocatorias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alerta_usuario_idx" ON "alertas" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "cambio_conv_idx" ON "cambios" USING btree ("convocatoria_id","detectado_en");--> statement-breakpoint
CREATE INDEX "coin_puntaje_idx" ON "coincidencias" USING btree ("usuario_id","puntaje");--> statement-breakpoint
CREATE INDEX "dist_prov_idx" ON "distritos" USING btree ("provincia_id");--> statement-breakpoint
CREATE INDEX "doc_sha_idx" ON "documentos_archivados" USING btree ("sha256");--> statement-breakpoint
CREATE INDEX "ejec_tarea_idx" ON "ejecuciones" USING btree ("tarea","inicio");--> statement-breakpoint
CREATE INDEX "pitem_usuario_idx" ON "perfil_items" USING btree ("usuario_id","tipo");--> statement-breakpoint
CREATE INDEX "prov_region_idx" ON "provincias" USING btree ("region_id");--> statement-breakpoint
CREATE UNIQUE INDEX "prov_region_slug_uq" ON "provincias" USING btree ("region_id","slug");--> statement-breakpoint
CREATE INDEX "req_conv_idx" ON "requisitos" USING btree ("convocatoria_id");--> statement-breakpoint
CREATE INDEX "ses_usuario_idx" ON "sesiones" USING btree ("usuario_id");--> statement-breakpoint
ALTER TABLE "convocatorias" ADD CONSTRAINT "convocatorias_provincia_id_provincias_id_fk" FOREIGN KEY ("provincia_id") REFERENCES "public"."provincias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convocatorias" ADD CONSTRAINT "convocatorias_distrito_id_distritos_id_fk" FOREIGN KEY ("distrito_id") REFERENCES "public"."distritos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conv_busqueda_trgm_idx" ON "convocatorias" USING gin ("busqueda" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "conv_provincia_idx" ON "convocatorias" USING btree ("provincia_id");--> statement-breakpoint
CREATE INDEX "conv_fuente_idx" ON "convocatorias" USING btree ("fuente","estado");--> statement-breakpoint
UPDATE "convocatorias" SET "fuente" = CASE WHEN "documentos"::text LIKE '%app.servir.gob.pe%' THEN 'servir' WHEN "fuente_url" LIKE 'https://www.gob.pe/institucion/%' THEN 'gobpe' WHEN "fuente_url" LIKE 'https://example.com/demo/%' THEN 'demo' ELSE 'manual' END;
