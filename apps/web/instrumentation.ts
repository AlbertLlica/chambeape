/**
 * - Producción: avisa en los logs si hay secretos débiles (el admin y /api/revalidar quedan desactivados).
 * - Solo desarrollo (WORKER_EN_WEB=1): corre las tareas del worker dentro del servidor de Next,
 *   para que web y worker compartan la misma instancia de PGlite (que es de un solo proceso).
 *   En producción el worker es un contenedor aparte y esta variable no se define.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  if (process.env.NODE_ENV === "production") {
    const { secretoFuerte } = await import("./lib/seguridad");
    if (!secretoFuerte(process.env.ADMIN_PASSWORD, 12)) {
      console.error("[seguridad] ADMIN_PASSWORD vacía, corta (<12) o de ejemplo: /admin queda DESACTIVADO.");
    }
    if (!secretoFuerte(process.env.REVALIDATE_TOKEN, 24)) {
      console.error("[seguridad] REVALIDATE_TOKEN vacío, corto (<24) o de ejemplo: /api/revalidar queda DESACTIVADO.");
    }
  }

  if (process.env.WORKER_EN_WEB !== "1") return;
  const { iniciarProgramador } = await import("@chambea/worker/programador");
  void iniciarProgramador();
}
