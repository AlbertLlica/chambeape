import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

/** Sube desde el cwd hasta encontrar pnpm-workspace.yaml (raíz del monorepo). */
export function raizMonorepo(): string {
  let dir = process.cwd();
  for (;;) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const padre = path.dirname(dir);
    if (padre === dir) return process.cwd();
    dir = padre;
  }
}

/** Carga el .env de la raíz si existe (los scripts y Next no lo leen solos en un monorepo). */
export function cargarEnv() {
  const archivo = path.join(raizMonorepo(), ".env");
  if (existsSync(archivo)) {
    try {
      process.loadEnvFile(archivo);
    } catch {
      /* variables ya definidas o archivo inválido: se ignora */
    }
  }
}

type Conexion = { db: Db; cerrar: () => Promise<void> };

function conectar(): Conexion {
  cargarEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");

  if (url.startsWith("pglite-dump:")) {
    // Demo sin servidor (p. ej. Vercel): carga en memoria un volcado comprimido de PGlite.
    // Los cambios viven solo mientras dura la instancia; los datos vuelven al volcado al reiniciar.
    const rel = url.slice("pglite-dump:".length);
    const candidatos = [path.resolve(process.cwd(), rel), path.resolve(raizMonorepo(), rel), path.resolve(raizMonorepo(), "apps/web", rel)];
    const archivo = candidatos.find((c) => existsSync(c));
    if (!archivo) throw new Error(`No se encontró el volcado ${rel}`);
    const cliente = new PGlite({ loadDataDir: new Blob([readFileSync(archivo)]), extensions: { pg_trgm } });
    const db = drizzlePglite(cliente, { schema }) as unknown as Db;
    return { db, cerrar: () => cliente.close() };
  }

  if (url.startsWith("pglite:")) {
    // Solo desarrollo: Postgres embebido en un directorio local, un único proceso a la vez.
    const dir = path.resolve(raizMonorepo(), url.slice("pglite:".length) || ".data/pglite");
    mkdirSync(dir, { recursive: true });
    // pg_trgm: índice trigram del buscador (en producción viene en la imagen oficial de Postgres).
    const cliente = new PGlite(dir, { extensions: { pg_trgm } });
    const db = drizzlePglite(cliente, { schema }) as unknown as Db;
    return { db, cerrar: () => cliente.close() };
  }

  // DB_STATEMENT_TIMEOUT_MS (web): corta consultas que se eternizan para que no acaparen el pool
  // y tumben el sitio. El worker no lo define (sus tareas por lote pueden tardar más).
  const limite = Number(process.env.DB_STATEMENT_TIMEOUT_MS) || 0;
  const cliente = postgres(url, {
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idle_timeout: 30,
    connect_timeout: 10,
    ...(limite > 0 ? { connection: { statement_timeout: limite } } : {}),
  });
  return { db: drizzlePostgres(cliente, { schema }), cerrar: () => cliente.end() };
}

// Se guarda en globalThis para que el recargado en caliente de Next no abra conexiones de más.
const g = globalThis as unknown as { __chambeaDb?: Conexion };

export function getDb(): Db {
  g.__chambeaDb ??= conectar();
  return g.__chambeaDb.db;
}

export async function cerrarDb() {
  if (g.__chambeaDb) {
    await g.__chambeaDb.cerrar();
    g.__chambeaDb = undefined;
  }
}

export { schema };
