import { cargarEnv, cerrarDb } from "@chambea/core";
import { correr } from "./programador";
import { TAREAS, type NombreTarea } from "./tareas";

// Uso: pnpm tarea <vencer|ingesta|alertas>
cargarEnv();
const nombre = process.argv[2] as NombreTarea;
if (!(nombre in TAREAS)) {
  console.error(`Tarea desconocida. Opciones: ${Object.keys(TAREAS).join(", ")}`);
  process.exit(1);
}
await correr(nombre); // deja constancia en la tabla ejecuciones
await cerrarDb();
