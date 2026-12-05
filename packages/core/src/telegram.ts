import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { usuarios } from "./schema";

/**
 * Alertas por Telegram con la Bot API oficial (https://core.telegram.org/bots/api). Gratis.
 * Vinculación: el usuario abre t.me/<bot>?start=<código> y el worker lee /start <código>
 * con getUpdates (sin webhook, para no exponer otra ruta pública).
 *
 * Variables: TELEGRAM_BOT_TOKEN y TELEGRAM_BOT_USUARIO (nombre del bot sin @).
 */

const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";
export const telegramActivo = () => Boolean(token() && process.env.TELEGRAM_BOT_USUARIO);
export const enlaceTelegram = (codigo: string) => `https://t.me/${process.env.TELEGRAM_BOT_USUARIO}?start=${codigo}`;

async function api<T>(metodo: string, cuerpo: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token()}/${metodo}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!json.ok) throw new Error(`Telegram ${metodo}: ${json.description}`);
  return json.result;
}

/** Envía un mensaje (HTML simple). Sin token configurado, lo imprime en consola. */
export async function enviarTelegram(chatId: string, html: string) {
  if (!token()) return console.log(`[telegram:simulado] ${chatId}: ${html.replace(/<[^>]+>/g, "")}`);
  await api("sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true });
}

let ultimoUpdate = 0;

/** Procesa los "/start <código>" pendientes y vincula el chat con la cuenta. */
export async function vincularTelegram(): Promise<number> {
  if (!telegramActivo()) return 0;
  const updates = await api<{ update_id: number; message?: { chat: { id: number }; text?: string } }[]>("getUpdates", {
    offset: ultimoUpdate + 1,
    timeout: 0,
    allowed_updates: ["message"],
  });
  let n = 0;
  for (const u of updates) {
    ultimoUpdate = Math.max(ultimoUpdate, u.update_id);
    const codigo = u.message?.text?.match(/^\/start\s+([A-Za-z0-9_-]{8,64})$/)?.[1];
    if (!codigo || !u.message) continue;
    const db = getDb();
    const [usr] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.telegramCodigo, codigo)).limit(1);
    if (!usr) {
      await enviarTelegram(String(u.message.chat.id), "El código no es válido o ya se usó. Genera uno nuevo desde tu perfil.");
      continue;
    }
    await db.update(usuarios).set({ telegramChatId: String(u.message.chat.id), telegramCodigo: null }).where(eq(usuarios.id, usr.id));
    await enviarTelegram(String(u.message.chat.id), "✅ Listo: recibirás aquí tus alertas de convocatorias.");
    n++;
  }
  return n;
}
