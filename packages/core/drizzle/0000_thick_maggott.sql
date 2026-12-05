CREATE TYPE "public"."estado_convocatoria" AS ENUM('borrador', 'publicada', 'vencida', 'cancelada');--> statement-breakpoint
CREATE TYPE "public"."frecuencia" AS ENUM('diaria', 'semanal');--> statement-breakpoint
CREATE TYPE "public"."modalidad" AS ENUM('presencial', 'remoto', 'hibrido');--> statement-breakpoint
CREATE TYPE "public"."nivel" AS ENUM('secundaria', 'tecnico', 'estudiante', 'egresado', 'bachiller', 'titulado', 'maestria', 'sin_requisito');--> statement-breakpoint
CREATE TYPE "public"."regimen" AS ENUM('cas', 'd276', 'd728', 'practicas', 'privado', 'otro');--> statement-breakpoint
CREATE TYPE "public"."tipo_institucion" AS ENUM('publica', 'privada');--> statement-breakpoint
CREATE TABLE "carreras" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"sinonimos" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "carreras_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "convocatoria_carreras" (
	"convocatoria_id" integer NOT NULL,
	"carrera_id" integer NOT NULL,
	CONSTRAINT "convocatoria_carreras_convocatoria_id_carrera_id_pk" PRIMARY KEY("convocatoria_id","carrera_id")
);
--> statement-breakpoint
CREATE TABLE "convocatorias" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"institucion_id" integer NOT NULL,
	"titulo" text NOT NULL,
	"codigo_proceso" text,
	"regimen" "regimen" DEFAULT 'otro' NOT NULL,
	"nivel" "nivel" DEFAULT 'sin_requisito' NOT NULL,
	"modalidad" "modalidad" DEFAULT 'presencial' NOT NULL,
	"region_id" integer NOT NULL,
	"ubicacion" text,
	"sueldo" integer,
	"vacantes" integer,
	"fecha_publicacion" date NOT NULL,
	"fecha_cierre" date,
	"estado" "estado_convocatoria" DEFAULT 'publicada' NOT NULL,
	"fuente_url" text NOT NULL,
	"fuente_hash" text NOT NULL,
	"resumen" text,
	"requisitos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"funciones" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"documentos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"etapas" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"destacado_hasta" timestamp with time zone,
	"clics_salida" integer DEFAULT 0 NOT NULL,
	"busqueda" text DEFAULT '' NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (to_tsvector('spanish', busqueda)) STORED,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instituciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"siglas" text,
	"tipo" "tipo_institucion" DEFAULT 'publica' NOT NULL,
	"region_id" integer,
	"logo_url" text,
	"web" text,
	"ruc" text,
	"verificada" boolean DEFAULT false NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instituciones_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "regiones" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "regiones_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "suscriptores" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"token" text NOT NULL,
	"confirmado" boolean DEFAULT false NOT NULL,
	"region_id" integer,
	"carrera_id" integer,
	"nivel" "nivel",
	"frecuencia" "frecuencia" DEFAULT 'diaria' NOT NULL,
	"ultimo_envio" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "suscriptores_token_unique" UNIQUE("token"),
	CONSTRAINT "sus_email_filtro_uq" UNIQUE NULLS NOT DISTINCT("email","region_id","carrera_id","nivel")
);
--> statement-breakpoint
ALTER TABLE "convocatoria_carreras" ADD CONSTRAINT "convocatoria_carreras_convocatoria_id_convocatorias_id_fk" FOREIGN KEY ("convocatoria_id") REFERENCES "public"."convocatorias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convocatoria_carreras" ADD CONSTRAINT "convocatoria_carreras_carrera_id_carreras_id_fk" FOREIGN KEY ("carrera_id") REFERENCES "public"."carreras"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convocatorias" ADD CONSTRAINT "convocatorias_institucion_id_instituciones_id_fk" FOREIGN KEY ("institucion_id") REFERENCES "public"."instituciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convocatorias" ADD CONSTRAINT "convocatorias_region_id_regiones_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instituciones" ADD CONSTRAINT "instituciones_region_id_regiones_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suscriptores" ADD CONSTRAINT "suscriptores_region_id_regiones_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suscriptores" ADD CONSTRAINT "suscriptores_carrera_id_carreras_id_fk" FOREIGN KEY ("carrera_id") REFERENCES "public"."carreras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cc_carrera_idx" ON "convocatoria_carreras" USING btree ("carrera_id");--> statement-breakpoint
CREATE UNIQUE INDEX "conv_slug_uq" ON "convocatorias" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "conv_hash_uq" ON "convocatorias" USING btree ("fuente_hash");--> statement-breakpoint
CREATE INDEX "conv_estado_cierre_idx" ON "convocatorias" USING btree ("estado","fecha_cierre");--> statement-breakpoint
CREATE INDEX "conv_region_idx" ON "convocatorias" USING btree ("region_id","estado");--> statement-breakpoint
CREATE INDEX "conv_inst_idx" ON "convocatorias" USING btree ("institucion_id");--> statement-breakpoint
CREATE INDEX "conv_creado_idx" ON "convocatorias" USING btree ("creado_en");--> statement-breakpoint
CREATE INDEX "conv_search_idx" ON "convocatorias" USING gin ("search");--> statement-breakpoint
CREATE INDEX "inst_region_idx" ON "instituciones" USING btree ("region_id");