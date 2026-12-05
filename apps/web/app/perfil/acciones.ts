"use server";

import { randomBytes } from "node:crypto";
import { getDb, normalizar } from "@chambea/core";
import { recalcularCoincidencias } from "@chambea/core/coincidencias";
import { analizarCv, huellaArchivo, MAX_CV_BYTES, textoDeCv, type SugerenciasCv } from "@chambea/core/cv";
import { alertas, carreras, convocatorias, cvs, perfilItems, perfiles, regiones, seguimientos, usuarios, type FiltrosAlerta } from "@chambea/core/schema";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { permitir } from "@/lib/seguridad";
import { cerrarSesion, exigirUsuario } from "@/lib/sesion";

const NIVELES = ["secundaria", "tecnico", "estudiante", "egresado", "bachiller", "titulado", "maestria"] as const;
const lista = (form: FormData, k: string) => form.getAll(k).map(String).filter(Boolean);
const entero = (v: FormDataEntryValue | null) => {
  const n = Number(v);
  return Number.isFinite(n) && String(v ?? "").trim() !== "" ? Math.max(0, Math.round(n)) : null;
};

async function idsPorSlug(tabla: typeof carreras | typeof regiones, slugs: string[]) {
  if (!slugs.length) return [];
  return (await getDb().select({ id: tabla.id }).from(tabla).where(inArray(tabla.slug, slugs))).map((x) => x.id);
}

async function despues(usuarioId: number) {
  await recalcularCoincidencias(usuarioId);
  revalidatePath("/perfil");
  revalidatePath("/mis-oportunidades");
}

export async function guardarPerfil(form: FormData) {
  const u = await exigirUsuario();
  const nivel = String(form.get("nivel") ?? "");
  const anios = (k: string) => {
    const v = form.get(k);
    return String(v ?? "").trim() === "" ? null : Math.round(Math.max(0, Number(v)) * 12);
  };
  const valores = {
    nivel: (NIVELES as readonly string[]).includes(nivel) ? (nivel as (typeof NIVELES)[number]) : null,
    carreraIds: await idsPorSlug(carreras, lista(form, "carreras").slice(0, 5)),
    regionIds: await idsPorSlug(regiones, lista(form, "regiones").slice(0, 26)),
    modalidades: lista(form, "modalidades").filter((m) => ["presencial", "hibrido", "remoto"].includes(m)),
    sectores: lista(form, "sectores").filter((s) => ["publica", "privada"].includes(s)),
    sueldoMin: entero(form.get("sueldoMin")),
    experienciaMeses: anios("experienciaAnios"),
    experienciaPublicaMeses: anios("experienciaPublicaAnios"),
    colegiado: form.get("colegiado") === "on",
    habilitado: form.get("habilitado") === "on",
    habilidades: String(form.get("habilidades") ?? "")
      .split(/[,;\n]+/)
      .map((h) => normalizar(h))
      .filter((h) => h.length > 1)
      .slice(0, 40),
    actualizadoEn: new Date(),
  };
  await getDb().insert(perfiles).values({ usuarioId: u.id, ...valores }).onConflictDoUpdate({ target: perfiles.usuarioId, set: valores });
  const nombre = String(form.get("nombre") ?? "").trim().slice(0, 80);
  await getDb().update(usuarios).set({ nombre: nombre || null }).where(eq(usuarios.id, u.id));
  await despues(u.id);
}

const Item = z.object({
  tipo: z.enum(["formacion", "experiencia", "curso", "certificacion"]),
  titulo: z.string().trim().min(2).max(200),
  institucion: z.string().trim().max(200).optional(),
  inicio: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  fin: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  horas: z.coerce.number().int().min(1).max(5000).optional(),
});

export async function agregarItem(form: FormData) {
  const u = await exigirUsuario();
  const vacio = (k: string) => (String(form.get(k) ?? "").trim() === "" ? undefined : String(form.get(k)));
  const p = Item.safeParse({
    tipo: form.get("tipo"),
    titulo: form.get("titulo"),
    institucion: vacio("institucion"),
    inicio: vacio("inicio"),
    fin: vacio("fin"),
    horas: vacio("horas"),
  });
  if (!p.success) return;
  const d = p.data;
  await getDb()
    .insert(perfilItems)
    .values({
      usuarioId: u.id,
      tipo: d.tipo,
      titulo: d.titulo,
      institucion: d.institucion ?? null,
      inicio: d.inicio ? `${d.inicio}-01` : null,
      fin: d.fin ? `${d.fin}-01` : null,
      horas: d.horas ?? null,
      sectorPublico: form.get("sectorPublico") === "on",
    });
  await despues(u.id);
}

export async function eliminarItem(form: FormData) {
  const u = await exigirUsuario();
  await getDb()
    .delete(perfilItems)
    .where(and(eq(perfilItems.id, Number(form.get("id"))), eq(perfilItems.usuarioId, u.id)));
  await despues(u.id);
}

const MAX_CV_SIMULTANEOS = 2;
let cvEnProceso = 0;

/** Sube un CV (PDF/DOCX). Exige consentimiento expreso. No se guarda el archivo, solo su texto y su huella. */
export async function subirCv(form: FormData) {
  const u = await exigirUsuario();
  if (form.get("consentimiento") !== "on") redirect("/perfil?cv=consentimiento#cv");
  const archivo = form.get("cv");
  if (!(archivo instanceof File) || !archivo.size) redirect("/perfil?cv=vacio#cv");
  if (archivo.size > MAX_CV_BYTES) redirect("/perfil?cv=grande#cv");
  // Leer un PDF/DOCX cuesta CPU y memoria: pocas subidas por usuario y pocas a la vez en todo el servidor.
  if (!permitir(`cv:${u.id}`, 5, 60 * 60_000)) redirect("/perfil?cv=limite#cv");
  if (cvEnProceso >= MAX_CV_SIMULTANEOS) redirect("/perfil?cv=ocupado#cv");
  const datos = new Uint8Array(await archivo.arrayBuffer());
  let texto: string;
  cvEnProceso++;
  try {
    texto = await textoDeCv(archivo.name, datos);
  } catch {
    redirect("/perfil?cv=formato#cv");
  } finally {
    cvEnProceso--;
  }
  if (texto.replace(/\s/g, "").length < 100) redirect("/perfil?cv=escaneado#cv");
  const db = getDb();
  await db.update(usuarios).set({ consentimientoCvEn: new Date() }).where(eq(usuarios.id, u.id));
  // Un solo CV por usuario: el nuevo reemplaza al anterior.
  await db.delete(cvs).where(eq(cvs.usuarioId, u.id));
  await db.insert(cvs).values({
    usuarioId: u.id,
    nombreArchivo: archivo.name.slice(0, 120),
    sha256: huellaArchivo(datos),
    texto: texto.slice(0, 60_000),
    sugerencias: analizarCv(texto) as unknown as Record<string, unknown>,
  });
  revalidatePath("/perfil");
  redirect("/perfil?cv=ok#cv");
}

/** Aplica al perfil las sugerencias del CV que el usuario confirmó (casillas marcadas). */
export async function aplicarSugerencias(form: FormData) {
  const u = await exigirUsuario();
  const db = getDb();
  const [cv] = await db.select().from(cvs).where(eq(cvs.usuarioId, u.id)).limit(1);
  if (!cv?.sugerencias) return;
  const s = cv.sugerencias as unknown as SugerenciasCv;
  const elegido = (k: string) => form.get(k) === "on";
  const [actual] = await db.select().from(perfiles).where(eq(perfiles.usuarioId, u.id)).limit(1);
  const carrerasCv = elegido("carreras") ? await idsPorSlug(carreras, s.carreras) : [];
  const valores = {
    nivel: elegido("nivel") && s.nivel ? s.nivel : actual?.nivel ?? null,
    carreraIds: [...new Set([...(actual?.carreraIds ?? []), ...carrerasCv])].slice(0, 5),
    experienciaMeses: elegido("experiencia") && s.experienciaMeses != null ? s.experienciaMeses : actual?.experienciaMeses ?? null,
    experienciaPublicaMeses:
      elegido("experienciaPublica") && s.experienciaPublicaMeses != null ? s.experienciaPublicaMeses : actual?.experienciaPublicaMeses ?? null,
    colegiado: (elegido("colegiatura") && s.colegiado) || (actual?.colegiado ?? false),
    habilitado: (elegido("colegiatura") && s.habilitado) || (actual?.habilitado ?? false),
    habilidades: [...new Set([...(actual?.habilidades ?? []), ...(elegido("habilidades") ? s.habilidades.map(normalizar) : [])])].slice(0, 40),
    actualizadoEn: new Date(),
  };
  await db.insert(perfiles).values({ usuarioId: u.id, ...valores }).onConflictDoUpdate({ target: perfiles.usuarioId, set: valores });
  if (elegido("cursos")) {
    const existentes = new Set((await db.select({ t: perfilItems.titulo }).from(perfilItems).where(eq(perfilItems.usuarioId, u.id))).map((x) => normalizar(x.t)));
    const nuevos = [
      ...s.cursos.map((t) => ({ tipo: "curso" as const, titulo: t })),
      ...s.certificaciones.map((t) => ({ tipo: "certificacion" as const, titulo: t })),
    ].filter((x) => !existentes.has(normalizar(x.titulo)));
    if (nuevos.length) await db.insert(perfilItems).values(nuevos.map((x) => ({ usuarioId: u.id, ...x })));
  }
  await despues(u.id);
}

export async function eliminarCv() {
  const u = await exigirUsuario();
  await getDb().delete(cvs).where(eq(cvs.usuarioId, u.id));
  await getDb().update(usuarios).set({ consentimientoCvEn: null }).where(eq(usuarios.id, u.id));
  revalidatePath("/perfil");
}

export async function generarCodigoTelegram() {
  const u = await exigirUsuario();
  await getDb().update(usuarios).set({ telegramCodigo: randomBytes(12).toString("base64url") }).where(eq(usuarios.id, u.id));
  revalidatePath("/perfil");
}

export async function crearAlertaAvanzada(form: FormData) {
  const u = await exigirUsuario();
  const txt = (k: string) => String(form.get(k) ?? "").trim() || undefined;
  const filtros: FiltrosAlerta = {
    carrera: txt("carrera"),
    region: txt("region"),
    regimen: txt("regimen"),
    sector: txt("sector") === "publica" || txt("sector") === "privada" ? (txt("sector") as "publica" | "privada") : undefined,
    modalidad: txt("modalidad"),
    sueldoMin: entero(form.get("sueldoMin")) ?? undefined,
    compatibilidadMin: Math.min(100, entero(form.get("compatibilidadMin")) ?? 0) || undefined,
    palabras: String(form.get("palabras") ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p.length > 1)
      .slice(0, 5),
  };
  const nombre = txt("nombre") ?? [filtros.regimen?.toUpperCase(), filtros.carrera, filtros.region].filter(Boolean).join(" · ") ?? "Mi alerta";
  const db = getDb();
  const cuantas = await db.select({ id: alertas.id }).from(alertas).where(eq(alertas.usuarioId, u.id));
  if (cuantas.length >= 10) return;
  await db.insert(alertas).values({
    usuarioId: u.id,
    nombre: nombre.slice(0, 80) || "Mi alerta",
    filtros,
    canal: form.get("canal") === "telegram" ? "telegram" : "email",
  });
  revalidatePath("/perfil");
}

export async function eliminarAlerta(form: FormData) {
  const u = await exigirUsuario();
  await getDb()
    .delete(alertas)
    .where(and(eq(alertas.id, Number(form.get("id"))), eq(alertas.usuarioId, u.id)));
  revalidatePath("/perfil");
}

const ESTADOS = ["guardada", "postulada", "en_evaluacion", "entrevista", "seleccionada", "descartada"] as const;

/** Guarda una convocatoria o cambia el estado de la postulación. "quitar" la elimina del seguimiento. */
export async function actualizarSeguimiento(form: FormData) {
  const u = await exigirUsuario(String(form.get("volver") ?? "/mis-oportunidades"));
  const convocatoriaId = Number(form.get("convocatoriaId"));
  const estado = String(form.get("estado") ?? "guardada");
  const db = getDb();
  if (!Number.isInteger(convocatoriaId) || convocatoriaId <= 0) return;
  const [existe] = await db.select({ id: convocatorias.id }).from(convocatorias).where(eq(convocatorias.id, convocatoriaId)).limit(1);
  if (!existe) return;
  if (estado === "quitar") {
    await db.delete(seguimientos).where(and(eq(seguimientos.usuarioId, u.id), eq(seguimientos.convocatoriaId, convocatoriaId)));
  } else if ((ESTADOS as readonly string[]).includes(estado)) {
    const e = estado as (typeof ESTADOS)[number];
    await db
      .insert(seguimientos)
      .values({ usuarioId: u.id, convocatoriaId, estado: e })
      .onConflictDoUpdate({ target: [seguimientos.usuarioId, seguimientos.convocatoriaId], set: { estado: e, actualizadoEn: new Date() } });
  }
  revalidatePath("/mis-oportunidades");
}

/** Derecho de supresión (Ley 29733): borra la cuenta y todos sus datos (cascada). */
export async function eliminarCuenta(form: FormData) {
  const u = await exigirUsuario();
  if (form.get("confirmar") !== "ELIMINAR") redirect("/perfil?eliminar=confirmar#privacidad");
  await cerrarSesion();
  await getDb().delete(usuarios).where(eq(usuarios.id, u.id));
  redirect("/?cuenta=eliminada");
}
