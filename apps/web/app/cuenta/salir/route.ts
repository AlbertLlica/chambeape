import { NextResponse } from "next/server";
import { cerrarSesion } from "@/lib/sesion";
import { sitio } from "@/lib/site";

export async function POST() {
  await cerrarSesion();
  return NextResponse.redirect(new URL("/", sitio.url), 303);
}
