"use server";

import { randomBytes } from "node:crypto";
import { getDb } from "@chambea/core";
import { enviarEmail } from "@chambea/core/email";
import { carreras, regiones, suscriptores } from "@chambea/core/schema";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { ipDe, permitir } from "@/lib/seguridad";
import { sitio } from "@/lib/site";

export type EstadoAlerta = { ok: boolean; mensaje: string } | null;

const Datos = z.object({
  email: z.email("Escribe un correo válido").max(200),
  region: z.string().max(60).optional(),
  carrera: z.string().max(80).optional(),
  nivel: z
    .enum(["secundaria", "tecnico", "estudiante", "egresado", "bachiller", "titulado", "maestria", "sin_requisito"])
    .optional()
    .or(z.literal("")),
  frecuencia: z.enum(["diaria", "semanal"]).default("diaria"),
});

export async function crearAlerta(_prev: EstadoAlerta, form: FormData): Promise<EstadoAlerta> {
  // Campo trampa: los humanos no lo ven. A los bots se les responde "ok" sin guardar nada.
  if (String(form.get("web") ?? "")) return { ok: true, mensaje: "Te enviamos un correo. Abre el enlace para activar tu alerta." };
  form.delete("web");
  const p = Datos.safeParse(Object.fromEntries(form));
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Datos inválidos" };
  const d = p.data;
  const ip = ipDe(await headers());
  if ((ip && !permitir(`alerta-ip:${ip}`, 5, 15 * 60_000)) || !permitir(`alerta-email:${d.email.toLowerCase()}`, 3, 60 * 60_000)) {
    return { ok: false, mensaje: "Demasiados intentos. Espera unos minutos antes de crear otra alerta." };
  }
  const db = getDb();

  const regionId = d.region ? (await db.select({ id: regiones.id }).from(regiones).where(eq(regiones.slug, d.region)))[0]?.id : undefined;
  const carreraId = d.carrera ? (await db.select({ id: carreras.id }).from(carreras).where(eq(carreras.slug, d.carrera)))[0]?.id : undefined;

  const token = randomBytes(24).toString("base64url");
  const [fila] = await db
    .insert(suscriptores)
    .values({
      email: d.email.toLowerCase(),
      token,
      regionId: regionId ?? null,
      carreraId: carreraId ?? null,
      nivel: d.nivel || null,
      frecuencia: d.frecuencia,
    })
    .onConflictDoUpdate({
      target: [suscriptores.email, suscriptores.regionId, suscriptores.carreraId, suscriptores.nivel],
      set: { frecuencia: d.frecuencia },
    })
    .returning({ token: suscriptores.token, confirmado: suscriptores.confirmado });

  if (fila.confirmado) return { ok: true, mensaje: "Ya tenías esta alerta activa. Actualizamos la frecuencia." };

  const enlace = `${sitio.url}/alertas/confirmar/${fila.token}`;
  try {
    await enviarEmail({
      para: d.email,
      asunto: `Confirma tu alerta de empleo en ${sitio.nombre}`,
      html: `<p>¡Hola!</p><p>Confirma tu alerta para recibir nuevas convocatorias:</p><p><a href="${enlace}">Confirmar mi alerta</a></p><p>Si no la pediste, ignora este correo.</p>`,
    });
  } catch (e) {
    console.error("No se pudo enviar el correo de confirmación", e);
    return { ok: false, mensaje: "No pudimos enviar el correo. Inténtalo en unos minutos." };
  }
  return { ok: true, mensaje: "Te enviamos un correo. Abre el enlace para activar tu alerta." };
}
