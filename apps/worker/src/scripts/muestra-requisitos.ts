import { cerrarDb, getDb } from "@chambea/core";
import { sql } from "drizzle-orm";

/** Muestra aleatoria de requisitos extraídos para revisar su calidad a mano. Uso: tsx src/scripts/muestra-requisitos.ts [pdf|detalle_html] */
const origen = process.argv[2] ?? "pdf";
const r = await getDb().execute(
  sql`select left(fragmento, 110) f, tipo, obligatoriedad o, meses, pagina from requisitos where origen = ${origen} order by random() limit 30`,
);
for (const x of ((r as unknown as { rows?: Record<string, unknown>[] }).rows ?? (r as unknown as Record<string, unknown>[]))) {
  console.log(String(x.tipo).padEnd(23), String(x.o).slice(0, 4), String(x.meses ?? "-").padEnd(4), x.pagina ? `p${x.pagina}` : "  ", x.f);
}
await cerrarDb();
