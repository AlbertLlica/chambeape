import { like } from "drizzle-orm";
import { cerrarDb, getDb } from "../db";
import { convocatorias } from "../schema";

// Borra las convocatorias de demostración (las que apuntan a example.com/demo).
const borradas = await getDb()
  .delete(convocatorias)
  .where(like(convocatorias.fuenteUrl, "https://example.com/demo/%"))
  .returning({ id: convocatorias.id });
console.log(`✔ ${borradas.length} convocatorias de demostración eliminadas`);
await cerrarDb();
