import { readFile } from "node:fs/promises";
import path from "node:path";
import { cargarEnv, cerrarDb } from "@chambea/core";
import { importarLote } from "@chambea/core/ingesta";
import { revalidar } from "./tareas";

// Uso: pnpm importar ruta/al/archivo.json   (arreglo de ConvocatoriaEntrada)
cargarEnv();
const archivo = process.argv[2];
if (!archivo) {
  console.error("Uso: pnpm importar <archivo.json>");
  process.exit(1);
}
const datos = JSON.parse(await readFile(path.resolve(process.env.INIT_CWD ?? process.cwd(), archivo), "utf8"));
if (!Array.isArray(datos)) throw new Error("El archivo debe contener un arreglo JSON");
const r = await importarLote(datos);
console.log(`✔ ${r.creadas} creadas, ${r.actualizadas} actualizadas, ${r.errores.length} con error`);
for (const e of r.errores) console.log(`  #${e.indice}: ${e.error}`);
await revalidar(r.slugs);
await cerrarDb();
