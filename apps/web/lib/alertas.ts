import "server-only";
import { getDb } from "@chambea/core";
import { suscriptores } from "@chambea/core/schema";
import { eq } from "drizzle-orm";

export async function confirmar(token: string) {
  const [s] = await getDb().update(suscriptores).set({ confirmado: true }).where(eq(suscriptores.token, token)).returning({ email: suscriptores.email });
  return s ?? null;
}

export async function buscarPorToken(token: string) {
  const [s] = await getDb().select({ email: suscriptores.email }).from(suscriptores).where(eq(suscriptores.token, token)).limit(1);
  return s ?? null;
}

export async function darDeBaja(token: string) {
  await getDb().delete(suscriptores).where(eq(suscriptores.token, token));
}
