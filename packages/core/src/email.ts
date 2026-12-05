import { cargarEnv } from "./db";

export type Email = { para: string; asunto: string; html: string };

/** Envía con Brevo si hay BREVO_API_KEY; si no, lo muestra en consola (desarrollo). */
export async function enviarEmail({ para, asunto, html }: Email): Promise<void> {
  cargarEnv();
  const clave = process.env.BREVO_API_KEY;
  const remitente = process.env.EMAIL_FROM ?? "alertas@localhost";
  const nombre = process.env.SITE_NAME ?? "ChambeaPE";
  if (!clave) {
    console.log(`[email:simulado] Para: ${para} | Asunto: ${asunto}\n${html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 400)}`);
    return;
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": clave, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { email: remitente, name: nombre }, to: [{ email: para }], subject: asunto, htmlContent: html }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}
