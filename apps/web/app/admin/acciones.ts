"use server";

import { guardarConvocatoria, importarLote, type ConvocatoriaEntrada } from "@chambea/core/ingesta";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { credencialValida } from "@/lib/auth-admin";
import { revalidarTodo } from "@/lib/revalidar";

/** Las Server Actions se pueden invocar por POST desde cualquier ruta: se verifica la credencial aquí también. */
async function exigirAdmin() {
  if (!credencialValida((await headers()).get("authorization"))) throw new Error("No autorizado");
}

const lineas = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** "Título | https://url" o "Etapa | 2026-11-05" por línea */
const pares = (v: FormDataEntryValue | null) => lineas(v).map((l) => l.split("|").map((x) => x.trim()));

export type EstadoForm = { error?: string } | null;

export async function guardar(_prev: EstadoForm, form: FormData): Promise<EstadoForm> {
  await exigirAdmin();
  const texto = (k: string) => String(form.get(k) ?? "").trim() || null;
  const id = Number(form.get("id")) || undefined;
  const entrada: ConvocatoriaEntrada = {
    titulo: texto("titulo") ?? "",
    institucion: texto("institucion") ?? "",
    siglas: texto("siglas"),
    region: texto("region"),
    ubicacion: texto("ubicacion"),
    regimen: (texto("regimen") as ConvocatoriaEntrada["regimen"]) ?? undefined,
    nivel: (texto("nivel") as ConvocatoriaEntrada["nivel"]) ?? undefined,
    modalidad: (texto("modalidad") as ConvocatoriaEntrada["modalidad"]) ?? undefined,
    codigoProceso: texto("codigoProceso"),
    sueldo: texto("sueldo") ? Number(texto("sueldo")) : null,
    vacantes: texto("vacantes") ? Number(texto("vacantes")) : null,
    fechaPublicacion: texto("fechaPublicacion"),
    fechaCierre: texto("fechaCierre"),
    fuenteUrl: texto("fuenteUrl") ?? "",
    resumen: texto("resumen"),
    requisitos: lineas(form.get("requisitos")),
    funciones: lineas(form.get("funciones")),
    documentos: pares(form.get("documentos")).map(([titulo, url]) => ({ titulo, url: url ?? "" })),
    etapas: pares(form.get("etapas")).map(([nombre, fecha]) => ({ nombre, fecha: fecha || null })),
    carreras: String(form.get("carreras") ?? "").split(",").map((x) => x.trim()).filter(Boolean),
    estado: (texto("estado") as ConvocatoriaEntrada["estado"]) ?? undefined,
    destacadoHasta: texto("destacadoHasta"),
  };
  let slug: string;
  try {
    slug = (await guardarConvocatoria(entrada, { id })).slug;
  } catch (e) {
    return { error: e instanceof z.ZodError ? z.prettifyError(e) : (e as Error).message };
  }
  revalidarTodo([slug]);
  redirect(`/admin?ok=${encodeURIComponent(slug)}`);
}

export type EstadoImport = { mensaje: string; errores?: string[] } | null;

export async function importar(_prev: EstadoImport, form: FormData): Promise<EstadoImport> {
  await exigirAdmin();
  let datos: unknown;
  try {
    datos = JSON.parse(String(form.get("json") ?? ""));
  } catch {
    return { mensaje: "El texto no es JSON válido" };
  }
  if (!Array.isArray(datos)) return { mensaje: "Se esperaba un arreglo JSON: [ {...}, {...} ]" };
  const r = await importarLote(datos);
  revalidarTodo(r.slugs);
  return {
    mensaje: `${r.creadas} creadas, ${r.actualizadas} actualizadas, ${r.errores.length} con error`,
    errores: r.errores.map((e) => `#${e.indice}: ${e.error}`),
  };
}
