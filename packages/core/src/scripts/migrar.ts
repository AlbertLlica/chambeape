import path from "node:path";
import { migrate as migrarPglite } from "drizzle-orm/pglite/migrator";
import { migrate as migrarPostgres } from "drizzle-orm/postgres-js/migrator";
import { cerrarDb, getDb, raizMonorepo } from "../db";

const carpeta = path.join(raizMonorepo(), "packages/core/drizzle");
const db = getDb();
const esPglite = process.env.DATABASE_URL?.startsWith("pglite:");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
await (esPglite ? migrarPglite(db as any, { migrationsFolder: carpeta }) : migrarPostgres(db, { migrationsFolder: carpeta }));
console.log("✔ Migraciones aplicadas");
await cerrarDb();
