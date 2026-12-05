"use client";

import { BellRing, Loader2 } from "lucide-react";
import { useActionState } from "react";
import { crearAlerta, type EstadoAlerta } from "@/app/acciones";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type Opcion = { slug: string; nombre: string };

type Props = {
  regiones: Opcion[];
  carreras: Opcion[];
  regionInicial?: string;
  carreraInicial?: string;
  titulo?: string;
  compacto?: boolean;
};

export function FormAlerta({ regiones, carreras, regionInicial, carreraInicial, titulo, compacto }: Props) {
  const [estado, accion, enviando] = useActionState<EstadoAlerta, FormData>(crearAlerta, null);
  const campo = "w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm";

  if (estado?.ok) {
    return <Alert tono="exito">{estado.mensaje}</Alert>;
  }

  return (
    <form action={accion} className="rounded-xl border border-marca/30 bg-marca-claro/40 p-4">
      <p className="flex items-center gap-2 font-semibold">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-marca text-white">
          <BellRing className="size-4" aria-hidden />
        </span>
        {titulo ?? "Recibe nuevas convocatorias en tu correo"}
      </p>
      <p className="mt-1 mb-3 text-sm text-suave">Gratis. Te avisamos apenas salga una convocatoria con tu perfil.</p>
      <div className={`grid gap-2 ${compacto ? "" : "sm:grid-cols-2"}`}>
        <select name="region" defaultValue={regionInicial ?? ""} className={campo} aria-label="Región">
          <option value="">Todas las regiones</option>
          {regiones.map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.nombre}
            </option>
          ))}
        </select>
        <select name="carrera" defaultValue={carreraInicial ?? ""} className={campo} aria-label="Carrera">
          <option value="">Todas las carreras</option>
          {carreras.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.nombre}
            </option>
          ))}
        </select>
        <input type="email" name="email" required placeholder="tucorreo@gmail.com" className={`${campo} ${compacto ? "" : "sm:col-span-2"}`} />
        <input type="text" name="web" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <input type="hidden" name="frecuencia" value="diaria" />
        <Button disabled={enviando} className={compacto ? "" : "sm:col-span-2"}>
          {enviando ? <Loader2 className="animate-spin" aria-hidden /> : <BellRing aria-hidden />}
          {enviando ? "Enviando…" : "Crear alerta gratis"}
        </Button>
      </div>
      {estado && !estado.ok && <p className="mt-2 text-sm text-red-600">{estado.mensaje}</p>}
      <p className="mt-2 text-xs text-suave">Puedes darte de baja con un clic desde cualquier correo.</p>
    </form>
  );
}
