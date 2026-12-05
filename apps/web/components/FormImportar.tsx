"use client";

import { useActionState } from "react";
import { importar, type EstadoImport } from "@/app/admin/acciones";

const EJEMPLO = `[
  {
    "titulo": "Asistente Administrativo",
    "institucion": "Municipalidad Provincial de Cusco",
    "region": "Cusco",
    "sueldo": 2500,
    "fechaCierre": "2026-11-15",
    "fuenteUrl": "https://www.gob.pe/...",
    "resumen": "Apoyo en trámite documentario.",
    "requisitos": ["Bachiller en Administración", "1 año de experiencia"]
  }
]`;

export function FormImportar() {
  const [estado, accion, enviando] = useActionState<EstadoImport, FormData>(importar, null);
  return (
    <form action={accion} className="space-y-3">
      <textarea name="json" rows={18} placeholder={EJEMPLO} className="w-full rounded-lg border border-borde bg-white p-3 font-mono text-xs" />
      <button disabled={enviando} className="rounded-lg bg-marca px-4 py-2 font-semibold text-white disabled:opacity-60">
        {enviando ? "Importando…" : "Importar"}
      </button>
      {estado && (
        <div className="rounded-lg bg-slate-100 p-3 text-sm">
          <p className="font-semibold">{estado.mensaje}</p>
          {estado.errores?.map((e, i) => (
            <pre key={i} className="mt-1 whitespace-pre-wrap text-xs text-red-700">
              {e}
            </pre>
          ))}
        </div>
      )}
    </form>
  );
}
