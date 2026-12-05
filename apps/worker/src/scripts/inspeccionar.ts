import { cerrarDb, getDb } from "@chambea/core";
import { sql } from "drizzle-orm";

/** Resumen rápido del estado de la BD (desarrollo): pnpm --filter @chambea/worker exec tsx src/scripts/inspeccionar.ts */
const db = getDb();
const q = async (titulo: string, consulta: ReturnType<typeof sql>) => {
  const r = await db.execute(consulta);
  console.log(`\n== ${titulo}`);
  console.table((r as unknown as { rows?: unknown[] }).rows ?? r);
};
await q("Convocatorias por fuente y estado", sql`select fuente, estado, count(*)::int n from convocatorias group by 1,2 order by 1,2`);
await q("Requisitos por tipo y origen", sql`select tipo, origen, count(*)::int n, count(pagina)::int con_pagina from requisitos group by 1,2 order by 3 desc`);
await q("Ejemplos de requisitos desde PDF", sql`select left(fragmento,90) fragmento, tipo, meses, pagina from requisitos where origen='pdf' limit 8`);
await q("Ubicación con provincia/distrito", sql`select count(*) filter (where provincia_id is not null)::int con_provincia, count(*) filter (where distrito_id is not null)::int con_distrito, count(*)::int total from convocatorias where estado='publicada'`);
await q("Documentos archivados", sql`select count(*)::int n, count(*) filter (where escaneado)::int escaneados, sum(bytes)::bigint bytes from documentos_archivados`);
await q("Cambios registrados", sql`select campo, count(*)::int n from cambios group by 1 order by 2 desc`);
await q("Ejecuciones", sql`select tarea, estado, to_char(inicio,'YYYY-MM-DD HH24:MI') inicio from ejecuciones order by id desc limit 5`);
await cerrarDb();
