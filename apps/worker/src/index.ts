import { cargarEnv } from "@chambea/core";
import { iniciarProgramador } from "./programador";

cargarEnv();
await iniciarProgramador();

const salir = () => {
  console.log("Worker detenido");
  process.exit(0);
};
process.on("SIGTERM", salir);
process.on("SIGINT", salir);
