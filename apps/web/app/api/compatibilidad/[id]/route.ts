import { getDb } from "@chambea/core";
import { compatibilidadCon } from "@chambea/core/coincidencias";
import { seguimientos } from "@chambea/core/schema";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/sesion";

/**
 * Compatibilidad del usuario con una convocatoria. La ficha es estática (ISR + caché de
 * Cloudflare), así que la parte personal se pide desde el navegador y nunca se cachea.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const privado = { "cache-control": "private, no-store" };
  const id = Number((await params).id);
  const u = await usuarioActual();
  if (!u || !Number.isInteger(id)) return NextResponse.json({ logueado: false }, { headers: privado });
  const [resultado, [seg]] = await Promise.all([
    compatibilidadCon(u.id, id),
    getDb()
      .select({ estado: seguimientos.estado })
      .from(seguimientos)
      .where(and(eq(seguimientos.usuarioId, u.id), eq(seguimientos.convocatoriaId, id))),
  ]);
  return NextResponse.json({ logueado: true, resultado, estado: seg?.estado ?? null }, { headers: privado });
}
