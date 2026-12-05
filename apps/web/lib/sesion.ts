import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@chambea/core";
import { accesos, sesiones, usuarios } from "@chambea/core/schema";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

/**
 * Cuentas sin contraseña: el usuario recibe un enlace de un solo uso por correo (30 min).
 * En la BD solo se guarda el hash SHA-256 de cada token (enlace y sesión).
 */

export const COOKIE = "chambea_sesion";
const DIAS_SESION = 30;

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const tokenNuevo = () => randomBytes(32).toString("base64url");

export async function crearEnlaceAcceso(email: string): Promise<string> {
  const token = tokenNuevo();
  await getDb()
    .insert(accesos)
    .values({ tokenHash: hashToken(token), email: email.toLowerCase(), expira: new Date(Date.now() + 30 * 60_000) });
  return token;
}

/** Valida el enlace (un solo uso), crea el usuario si no existe y abre una sesión. Devuelve el token de sesión. */
export async function canjearEnlace(token: string): Promise<string | null> {
  const db = getDb();
  const [a] = await db
    .update(accesos)
    .set({ usado: true })
    .where(and(eq(accesos.tokenHash, hashToken(token)), eq(accesos.usado, false), gt(accesos.expira, new Date())))
    .returning({ email: accesos.email });
  if (!a) return null;
  const [u] = await db
    .insert(usuarios)
    .values({ email: a.email, ultimoAcceso: new Date() })
    .onConflictDoUpdate({ target: usuarios.email, set: { ultimoAcceso: new Date() } })
    .returning({ id: usuarios.id });
  const sesion = tokenNuevo();
  await db.insert(sesiones).values({ tokenHash: hashToken(sesion), usuarioId: u.id, expira: new Date(Date.now() + DIAS_SESION * 864e5) });
  return sesion;
}

export const opcionesCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: DIAS_SESION * 86400,
};

/** Usuario de la sesión actual, o null. Hace la página dinámica (lee cookies). */
export const usuarioActual = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [fila] = await getDb()
    .select({ id: usuarios.id, email: usuarios.email, nombre: usuarios.nombre, consentimientoCvEn: usuarios.consentimientoCvEn, telegramChatId: usuarios.telegramChatId })
    .from(sesiones)
    .innerJoin(usuarios, eq(usuarios.id, sesiones.usuarioId))
    .where(and(eq(sesiones.tokenHash, hashToken(token)), gt(sesiones.expira, new Date())))
    .limit(1);
  return fila ?? null;
});

export type Usuario = NonNullable<Awaited<ReturnType<typeof usuarioActual>>>;

export async function exigirUsuario(volverA = "/perfil"): Promise<Usuario> {
  const u = await usuarioActual();
  if (!u) redirect(`/cuenta?volver=${encodeURIComponent(volverA)}`);
  return u;
}

export async function cerrarSesion() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await getDb().delete(sesiones).where(eq(sesiones.tokenHash, hashToken(token)));
  jar.delete(COOKIE);
}
