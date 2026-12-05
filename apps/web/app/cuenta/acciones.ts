"use server";

import { enviarEmail } from "@chambea/core/email";
import { headers } from "next/headers";
import { z } from "zod";
import { ipDe, permitir, rutaInterna } from "@/lib/seguridad";
import { crearEnlaceAcceso } from "@/lib/sesion";
import { sitio } from "@/lib/site";

export type Estado = { ok: boolean; mensaje: string } | null;

const Datos = z.object({ email: z.email("Escribe un correo válido").max(200), volver: z.string().max(200).optional() });

/** Envía el enlace mágico de acceso. Responde lo mismo exista o no la cuenta (no revela correos). */
export async function enviarEnlace(_prev: Estado, form: FormData): Promise<Estado> {
  if (String(form.get("web") ?? "")) return { ok: true, mensaje: "Revisa tu correo." }; // campo trampa
  const p = Datos.safeParse({ email: form.get("email"), volver: form.get("volver") || undefined });
  if (!p.success) return { ok: false, mensaje: p.error.issues[0]?.message ?? "Datos inválidos" };
  // Evita usar el formulario para bombardear un buzón ajeno o agotar la cuota de Brevo.
  const ip = ipDe(await headers());
  const email = p.data.email.toLowerCase();
  if ((ip && !permitir(`acceso-ip:${ip}`, 5, 15 * 60_000)) || !permitir(`acceso-email:${email}`, 3, 15 * 60_000)) {
    return { ok: false, mensaje: "Pediste demasiados enlaces. Espera unos minutos y revisa tu correo (también la carpeta de spam)." };
  }
  const token = await crearEnlaceAcceso(p.data.email);
  const volver = rutaInterna(p.data.volver);
  const enlace = `${sitio.url}/cuenta/entrar?t=${token}&volver=${encodeURIComponent(volver)}`;
  // Desarrollo sin proveedor de correo: el enlace se muestra en la consola del servidor.
  if (!process.env.BREVO_API_KEY && process.env.NODE_ENV !== "production") console.log(`[acceso:dev] ${enlace}`);
  try {
    await enviarEmail({
      para: p.data.email,
      asunto: `Tu enlace para entrar a ${sitio.nombre}`,
      html: `<p>Hola:</p><p>Usa este enlace para entrar a tu cuenta. Vence en 30 minutos y sirve una sola vez.</p><p><a href="${enlace}">Entrar a ${sitio.nombre}</a></p><p>Si no lo pediste, ignora este correo.</p>`,
    });
  } catch (e) {
    console.error("No se pudo enviar el enlace de acceso", e);
    return { ok: false, mensaje: "No pudimos enviar el correo. Inténtalo en unos minutos." };
  }
  return { ok: true, mensaje: "Te enviamos un enlace a tu correo. Ábrelo desde este mismo dispositivo para entrar." };
}
