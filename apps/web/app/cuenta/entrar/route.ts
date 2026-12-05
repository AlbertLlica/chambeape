import { NextResponse, type NextRequest } from "next/server";
import { rutaInterna } from "@/lib/seguridad";
import { canjearEnlace, COOKIE, opcionesCookie } from "@/lib/sesion";
import { sitio } from "@/lib/site";

/** Canjea el enlace mágico, abre la sesión y redirige. */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const destino = rutaInterna(req.nextUrl.searchParams.get("volver"));
  // Los tokens son 32 bytes en base64url (43 caracteres): cualquier otra cosa ni se consulta.
  const sesion = /^[A-Za-z0-9_-]{40,64}$/.test(token) ? await canjearEnlace(token) : null;
  if (!sesion) return NextResponse.redirect(new URL("/cuenta?error=1", sitio.url));
  const res = NextResponse.redirect(new URL(destino, sitio.url));
  res.cookies.set(COOKIE, sesion, opcionesCookie);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
