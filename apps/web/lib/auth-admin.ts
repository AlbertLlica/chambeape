import { igualesSeguro, secretoFuerte } from "./seguridad";

/**
 * Basic Auth para /admin. Usado por proxy.ts y por las Server Actions del admin.
 * En producción el admin queda DESACTIVADO si la clave es débil o la de ejemplo.
 */
export function credencialValida(authorization: string | null): boolean {
  const usuario = process.env.ADMIN_USER;
  const clave = process.env.ADMIN_PASSWORD;
  if (!usuario || !secretoFuerte(clave, 12) || !authorization?.startsWith("Basic ")) return false;
  const esperado = btoa(`${usuario}:${clave}`);
  // Comparación en tiempo constante para no filtrar la clave por tiempos de respuesta
  return igualesSeguro(authorization.slice(6), esperado);
}
