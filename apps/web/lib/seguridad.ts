/**
 * Utilidades de seguridad compartidas por proxy.ts, rutas y Server Actions.
 * Sin "server-only" ni next/headers para poder usarse también desde el proxy.
 */

// ---------- Límite de peticiones (ventana fija, en memoria) ----------
// La web corre en un solo contenedor/proceso: un Map basta. Si algún día se escala a
// varias réplicas, cambiar por Redis (Upstash) o el rate limiting de Cloudflare.

type Cubo = { n: number; reinicio: number };
const g = globalThis as unknown as { __chambeaLimites?: Map<string, Cubo> };
const cubos = (g.__chambeaLimites ??= new Map());
const MAX_CLAVES = 50_000;

function limpiar(ahora: number) {
  for (const [k, c] of cubos) if (c.reinicio <= ahora) cubos.delete(k);
  // Ataque con muchísimas IPs distintas: se vacía antes que dejar crecer la memoria.
  if (cubos.size > MAX_CLAVES) cubos.clear();
}

/** true si la acción está permitida; false si `clave` superó `max` usos en la ventana. */
export function permitir(clave: string, max: number, ventanaMs: number): boolean {
  const ahora = Date.now();
  const c = cubos.get(clave);
  if (!c || c.reinicio <= ahora) {
    if (cubos.size >= MAX_CLAVES) limpiar(ahora);
    cubos.set(clave, { n: 1, reinicio: ahora + ventanaMs });
    return true;
  }
  c.n++;
  return c.n <= max;
}

/** Cuenta un uso sin bloquear (p. ej. intentos fallidos) y dice si ya se pasó del máximo. */
export function excedido(clave: string, max: number): boolean {
  const c = cubos.get(clave);
  return !!c && c.reinicio > Date.now() && c.n > max;
}

/**
 * IP del cliente. Caddy/Nginx ponen X-Real-IP con CF-Connecting-IP (Cloudflare).
 * Si no hay Cloudflare delante, se usa el último salto de X-Forwarded-For (lo añade el proxy,
 * el cliente no lo controla). Devuelve null si no se puede saber: en ese caso NO se limita,
 * para no bloquear a todos los visitantes bajo una misma "IP desconocida".
 */
export function ipDe(h: Headers): string | null {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = h.get("x-forwarded-for");
  const ultima = xff?.split(",").pop()?.trim();
  return ultima || null;
}

// ---------- Redirecciones internas ----------

/**
 * Devuelve `ruta` solo si es una ruta interna del sitio ("/perfil", "/convocatoria/x?y=1").
 * Bloquea "//evil.com", "/\evil.com", "https://...", saltos de línea y otros trucos de open redirect.
 */
export function rutaInterna(ruta: unknown, porDefecto = "/perfil"): string {
  if (typeof ruta !== "string" || ruta.length > 300) return porDefecto;
  if (!ruta.startsWith("/") || ruta.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(ruta)) return porDefecto;
  try {
    const base = "http://interno.invalid";
    const u = new URL(ruta, base);
    if (u.origin !== base) return porDefecto;
    return u.pathname + u.search + u.hash;
  } catch {
    return porDefecto;
  }
}

// ---------- Comparación en tiempo constante ----------

export function igualesSeguro(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

// ---------- Secretos débiles ----------

const DE_EJEMPLO = new Set(["cambia-esta-clave", "cambia-este-token-largo", "cambia-esta-clave-larga", "admin", "password", "123456"]);

/** En producción un secreto vacío, corto o copiado del .env.example se considera inválido. */
export function secretoFuerte(valor: string | undefined, minimo = 16): valor is string {
  if (!valor) return false;
  if (process.env.NODE_ENV !== "production") return true;
  return valor.length >= minimo && !DE_EJEMPLO.has(valor);
}
