import type { Metadata } from "next";
import Link from "next/link";
import { getDb, hoyLima, type Criterio } from "@chambea/core";
import { recalcularCoincidencias } from "@chambea/core/coincidencias";
import { coincidencias, convocatorias, instituciones, perfiles, regiones, seguimientos } from "@chambea/core/schema";
import { and, desc, eq, gte, isNull, max, or, sql } from "drizzle-orm";
import { IconoCriterio } from "@/components/ui/criterio";
import { estadoCierre, fechaCorta, soles } from "@/lib/formato";
import { exigirUsuario } from "@/lib/sesion";
import { actualizarSeguimiento } from "../perfil/acciones";

export const metadata: Metadata = { title: "Mis oportunidades", robots: { index: false } };

const ESTADOS = {
  guardada: "Guardada",
  postulada: "Postulé",
  en_evaluacion: "En evaluación",
  entrevista: "Entrevista",
  seleccionada: "Seleccionado(a)",
  descartada: "Descartada",
} as const;


type SP = Promise<{ ver?: string }>;

export default async function MisOportunidades({ searchParams }: { searchParams: SP }) {
  const u = await exigirUsuario("/mis-oportunidades");
  const verTodas = (await searchParams).ver === "todas";
  const db = getDb();
  const [perfil] = await db.select({ actualizadoEn: perfiles.actualizadoEn }).from(perfiles).where(eq(perfiles.usuarioId, u.id));
  if (!perfil) {
    return (
      <div className="contenedor max-w-2xl py-10">
        <h1 className="text-2xl font-bold">Mis oportunidades</h1>
        <p className="mt-3">Primero completa tu perfil profesional (o sube tu CV) para calcular tu compatibilidad con cada convocatoria.</p>
        <Link href="/perfil" className="mt-4 inline-block rounded-lg bg-marca px-4 py-2 font-semibold text-white">Completar mi perfil</Link>
      </div>
    );
  }

  // Recalcula si el perfil cambió o el cálculo tiene más de 6 horas.
  const [{ ultimo }] = await db.select({ ultimo: max(coincidencias.calculadoEn) }).from(coincidencias).where(eq(coincidencias.usuarioId, u.id));
  if (!ultimo || ultimo < perfil.actualizadoEn || Date.now() - new Date(ultimo).getTime() > 6 * 3600_000) await recalcularCoincidencias(u.id);

  const vigente = and(eq(convocatorias.estado, "publicada"), or(isNull(convocatorias.fechaCierre), gte(convocatorias.fechaCierre, hoyLima())));
  const filas = await db
    .select({
      id: convocatorias.id,
      slug: convocatorias.slug,
      titulo: convocatorias.titulo,
      sueldo: convocatorias.sueldo,
      fechaCierre: convocatorias.fechaCierre,
      institucion: instituciones.nombre,
      region: regiones.nombre,
      puntaje: coincidencias.puntaje,
      cumple: coincidencias.cumpleObligatorios,
      detalle: coincidencias.detalle,
      estado: seguimientos.estado,
    })
    .from(coincidencias)
    .innerJoin(convocatorias, eq(convocatorias.id, coincidencias.convocatoriaId))
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .leftJoin(seguimientos, and(eq(seguimientos.convocatoriaId, convocatorias.id), eq(seguimientos.usuarioId, u.id)))
    .where(and(eq(coincidencias.usuarioId, u.id), vigente, verTodas ? undefined : eq(coincidencias.cumpleObligatorios, true)))
    .orderBy(desc(coincidencias.puntaje), sql`${convocatorias.fechaCierre} asc nulls last`)
    .limit(60);

  const seguidas = await db
    .select({ id: convocatorias.id, slug: convocatorias.slug, titulo: convocatorias.titulo, fechaCierre: convocatorias.fechaCierre, estado: seguimientos.estado, institucion: instituciones.nombre })
    .from(seguimientos)
    .innerJoin(convocatorias, eq(convocatorias.id, seguimientos.convocatoriaId))
    .innerJoin(instituciones, eq(instituciones.id, convocatorias.institucionId))
    .where(eq(seguimientos.usuarioId, u.id))
    .orderBy(sql`${convocatorias.fechaCierre} asc nulls last`);

  return (
    <div className="contenedor max-w-5xl py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Mis oportunidades</h1>
          <p className="text-sm text-suave">
            Compatibilidad calculada con tu <Link href="/perfil" className="text-marca underline">perfil</Link>. Es una guía: verifica siempre las bases oficiales.
          </p>
        </div>
        <div className="flex gap-2 text-sm">
          <Link href="/mis-oportunidades" className={`rounded-full px-3 py-1 ${!verTodas ? "bg-marca text-white" : "border border-borde"}`}>Cumplo lo obligatorio</Link>
          <Link href="/mis-oportunidades?ver=todas" className={`rounded-full px-3 py-1 ${verTodas ? "bg-marca text-white" : "border border-borde"}`}>Todas</Link>
        </div>
      </div>

      {seguidas.length > 0 && (
        <section className="mt-6 rounded-xl border border-borde bg-white p-4">
          <h2 className="font-bold">Mis postulaciones</h2>
          <ul className="mt-2 divide-y divide-borde text-sm">
            {seguidas.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href={`/convocatoria/${s.slug}`} className="font-medium hover:text-marca">
                  {s.titulo} <span className="font-normal text-suave">· {s.institucion} · {estadoCierre(s.fechaCierre).texto}</span>
                </Link>
                <EstadoForm convocatoriaId={s.id} estado={s.estado} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-suave">
        {(
          [
            ["cumple", "cumple"],
            ["validar", "requiere validación"],
            ["sin_evidencia", "sin evidencia en tu perfil"],
            ["no_cumple", "no cumple"],
          ] as const
        ).map(([e, t]) => (
          <span key={e} className="flex items-center gap-1">
            <IconoCriterio estado={e} />
            {t}
          </span>
        ))}
      </p>
      {filas.length === 0 && (
        <p className="mt-4 rounded-lg bg-white p-4 text-sm">
          No encontramos convocatorias vigentes en las que cumplas todos los requisitos obligatorios. Revisa <Link href="/mis-oportunidades?ver=todas" className="text-marca underline">todas</Link> o completa tu perfil.
        </p>
      )}
      <ul className="mt-3 space-y-3">
        {filas.map((f) => {
          const criterios = f.detalle as Criterio[];
          const e = estadoCierre(f.fechaCierre);
          return (
            <li key={f.id} className="rounded-xl border border-borde bg-white p-4">
              <div className="flex gap-4">
                <div className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full text-lg font-bold ${f.cumple ? (f.puntaje >= 80 ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800") : "bg-slate-100 text-slate-600"}`}>
                  {f.puntaje}
                  <span className="text-[10px] font-normal">%</span>
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/convocatoria/${f.slug}`} className="font-semibold hover:text-marca">{f.titulo}</Link>
                  <p className="text-sm text-suave">
                    {f.institucion} · {f.region} · {soles(f.sueldo)} ·{" "}
                    <span className={e.tono === "urgente" ? "font-semibold text-acento" : ""}>{f.fechaCierre ? `cierra ${fechaCorta(f.fechaCierre)} (${e.texto.toLowerCase()})` : e.texto}</span>
                  </p>
                  <ul className="mt-2 grid gap-0.5 text-sm sm:grid-cols-2">
                    {criterios.slice(0, 6).map((c) => (
                      <li key={c.clave} className="flex items-start gap-1.5">
                        <IconoCriterio estado={c.estado} />
                        <span>{c.mensaje}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="mt-2 flex justify-end">
                <EstadoForm convocatoriaId={f.id} estado={f.estado} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function EstadoForm({ convocatoriaId, estado }: { convocatoriaId: number; estado: keyof typeof ESTADOS | null }) {
  return (
    <form action={actualizarSeguimiento} className="flex items-center gap-2 text-sm">
      <input type="hidden" name="convocatoriaId" value={convocatoriaId} />
      <select name="estado" defaultValue={estado ?? "guardada"} className="rounded-lg border border-borde px-2 py-1" aria-label="Estado">
        {Object.entries(ESTADOS).map(([k, n]) => (
          <option key={k} value={k}>{n}</option>
        ))}
        {estado && <option value="quitar">Quitar de mi lista</option>}
      </select>
      <button className="rounded-lg border border-marca px-3 py-1 text-marca hover:bg-marca-claro/40">{estado ? "Actualizar" : "Guardar"}</button>
    </form>
  );
}
