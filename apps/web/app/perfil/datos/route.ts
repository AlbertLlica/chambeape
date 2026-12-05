import { getDb } from "@chambea/core";
import { alertas, coincidencias, cvs, perfilItems, perfiles, seguimientos } from "@chambea/core/schema";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/sesion";

/** Derecho de acceso (Ley 29733): descarga en JSON todos los datos personales de la cuenta. */
export async function GET() {
  const u = await usuarioActual();
  if (!u) return new NextResponse("No autorizado", { status: 401 });
  const db = getDb();
  const [perfil, items, cv, misAlertas, misSeguimientos, misCoincidencias] = await Promise.all([
    db.select().from(perfiles).where(eq(perfiles.usuarioId, u.id)),
    db.select().from(perfilItems).where(eq(perfilItems.usuarioId, u.id)),
    db.select().from(cvs).where(eq(cvs.usuarioId, u.id)),
    db.select().from(alertas).where(eq(alertas.usuarioId, u.id)),
    db.select().from(seguimientos).where(eq(seguimientos.usuarioId, u.id)),
    db.select({ convocatoriaId: coincidencias.convocatoriaId, puntaje: coincidencias.puntaje }).from(coincidencias).where(eq(coincidencias.usuarioId, u.id)),
  ]);
  const datos = { exportadoEn: new Date().toISOString(), usuario: u, perfil: perfil[0] ?? null, items, cv, alertas: misAlertas, seguimientos: misSeguimientos, coincidencias: misCoincidencias };
  return new NextResponse(JSON.stringify(datos, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="mis-datos-chambeape.json"',
      "cache-control": "private, no-store",
    },
  });
}
