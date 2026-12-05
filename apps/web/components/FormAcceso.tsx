"use client";

import { useActionState } from "react";
import { enviarEnlace, type Estado } from "@/app/cuenta/acciones";
import { Alert } from "@/components/ui/alert";

export function FormAcceso({ volver }: { volver?: string }) {
  const [estado, accion, enviando] = useActionState<Estado, FormData>(enviarEnlace, null);
  if (estado?.ok) return <Alert tono="exito">{estado.mensaje}</Alert>;
  return (
    <form action={accion} className="space-y-3 rounded-xl border border-borde bg-white p-5">
      <label className="block text-sm font-medium">
        Correo electrónico
        <input type="email" name="email" required autoComplete="email" placeholder="tucorreo@gmail.com" className="mt-1 w-full rounded-lg border border-borde px-3 py-2" />
      </label>
      <input type="text" name="web" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <input type="hidden" name="volver" value={volver ?? "/perfil"} />
      <button disabled={enviando} className="w-full rounded-lg bg-marca px-4 py-2 font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">
        {enviando ? "Enviando…" : "Enviarme el enlace de acceso"}
      </button>
      {estado && !estado.ok && <p className="text-sm text-red-700">{estado.mensaje}</p>}
      <p className="text-xs text-suave">Sin contraseñas: te enviamos un enlace de un solo uso que vence en 30 minutos.</p>
    </form>
  );
}
