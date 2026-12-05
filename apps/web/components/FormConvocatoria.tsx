"use client";

import { useActionState } from "react";
import { guardar, type EstadoForm } from "@/app/admin/acciones";

type Opcion = { slug: string; nombre: string };
export type Inicial = Partial<Record<string, string | number | null>>;

const NIVELES = ["", "secundaria", "tecnico", "estudiante", "egresado", "bachiller", "titulado", "maestria", "sin_requisito"];
const REGIMENES = ["", "cas", "d276", "d728", "practicas", "privado", "otro"];
const c = "w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm";

export function FormConvocatoria({ regiones, v = {} }: { regiones: Opcion[]; v?: Inicial }) {
  const [estado, accion, enviando] = useActionState<EstadoForm, FormData>(guardar, null);
  const val = (k: string) => (v[k] == null ? "" : String(v[k]));

  // Funciones (no componentes) para que React no vuelva a montar los campos y no se pierda lo escrito.
  const campo = (n: string, t: string, tipo = "text", req = false) => (
    <label className="text-sm">
      <span className="mb-1 block font-medium">
        {t}
        {req && " *"}
      </span>
      <input name={n} type={tipo} defaultValue={val(n)} required={req} className={c} />
    </label>
  );
  const area = (n: string, t: string, ayuda?: string) => (
    <label className="text-sm md:col-span-2">
      <span className="mb-1 block font-medium">{t}</span>
      <textarea name={n} defaultValue={val(n)} rows={4} className={c} />
      {ayuda && <span className="text-xs text-suave">{ayuda}</span>}
    </label>
  );
  const sel = (n: string, t: string, ops: { v: string; t: string }[]) => (
    <label className="text-sm">
      <span className="mb-1 block font-medium">{t}</span>
      <select name={n} defaultValue={val(n)} className={c}>
        {ops.map((o) => (
          <option key={o.v} value={o.v}>
            {o.t}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <form action={accion} className="grid gap-4 rounded-xl border border-borde bg-white p-5 md:grid-cols-2">
      {v.id != null && <input type="hidden" name="id" value={String(v.id)} />}
      {campo("titulo", "Puesto / título", "text", true)}
      {campo("fuenteUrl", "URL oficial de la convocatoria", "url", true)}
      {campo("institucion", "Institución", "text", true)}
      {campo("siglas", "Siglas")}
      {sel("region", "Región", regiones.map((r) => ({ v: r.slug, t: r.nombre })))}
      {campo("ubicacion", "Ciudad / distrito")}
      {sel("regimen", "Régimen (vacío = detectar)", REGIMENES.map((x) => ({ v: x, t: x || "— detectar —" })))}
      {sel("nivel", "Nivel (vacío = detectar)", NIVELES.map((x) => ({ v: x, t: x || "— detectar —" })))}
      {sel("modalidad", "Modalidad", [
        { v: "presencial", t: "Presencial" },
        { v: "hibrido", t: "Híbrido" },
        { v: "remoto", t: "Remoto" },
      ])}
      {campo("codigoProceso", "Código de proceso (ej. CAS N.º 012-2026)")}
      {campo("sueldo", "Sueldo mensual S/ (vacío = no especificado)", "number")}
      {campo("vacantes", "Vacantes", "number")}
      {campo("fechaPublicacion", "Fecha de publicación", "date")}
      {campo("fechaCierre", "Fecha de cierre", "date")}
      {sel("estado", "Estado", ["publicada", "borrador", "vencida", "cancelada"].map((x) => ({ v: x, t: x })))}
      {campo("destacadoHasta", "Destacada hasta (aviso pagado)", "date")}
      {area("resumen", "Resumen (con tus palabras, 1-3 frases)")}
      {area("requisitos", "Requisitos", "Uno por línea")}
      {area("funciones", "Funciones", "Una por línea")}
      {area("documentos", "Documentos", "Uno por línea: Título | https://url")}
      {area("etapas", "Cronograma", "Una por línea: Etapa | AAAA-MM-DD")}
      {area("carreras", "Carreras (opcional)", "Separadas por coma. Además se detectan solas a partir del texto.")}
      {estado?.error && <pre className="whitespace-pre-wrap rounded bg-red-50 p-3 text-sm text-red-700 md:col-span-2">{estado.error}</pre>}
      <button disabled={enviando} className="rounded-lg bg-marca px-4 py-3 font-semibold text-white disabled:opacity-60 md:col-span-2">
        {enviando ? "Guardando…" : "Guardar y publicar"}
      </button>
    </form>
  );
}
