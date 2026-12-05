"use client";

import { Bookmark, BookmarkCheck, Gauge, Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import type { ResultadoCompatibilidad } from "@chambea/core/compatibilidad";
import { actualizarSeguimiento } from "@/app/perfil/acciones";
import { Button, botonVariantes } from "@/components/ui/button";
import { IconoCriterio } from "@/components/ui/criterio";

type Respuesta = { logueado: false } | { logueado: true; resultado: ResultadoCompatibilidad | null; estado: string | null };

/** Recuadro personal de la ficha: compatibilidad con el perfil y botón para guardar la convocatoria. */
export function CajaCompatibilidad({ id, slug }: { id: number; slug: string }) {
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [pendiente, iniciar] = useTransition();
  const cargar = useCallback(() => {
    fetch(`/api/compatibilidad/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then(setDatos)
      .catch(() => setDatos(null));
  }, [id]);
  useEffect(cargar, [cargar]);

  if (!datos) return null;
  if (!datos.logueado) {
    return (
      <div className="rounded-xl border border-marca/30 bg-marca-claro/40 p-4 text-sm">
        <p className="font-semibold">¿Cumples el perfil?</p>
        <p className="mt-1 text-suave">Crea tu perfil o sube tu CV y te decimos qué requisitos cumples.</p>
        <Link href={`/cuenta?volver=/convocatoria/${slug}`} className={botonVariantes({ tamano: "sm", className: "mt-3" })}>
          <Gauge aria-hidden />
          Calcular mi compatibilidad
        </Link>
      </div>
    );
  }
  const r = datos.resultado;
  const guardar = (estado: string) =>
    iniciar(async () => {
      const f = new FormData();
      f.set("convocatoriaId", String(id));
      f.set("estado", estado);
      f.set("volver", `/convocatoria/${slug}`);
      await actualizarSeguimiento(f);
      cargar();
    });

  return (
    <div className="rounded-xl border border-borde bg-white p-4 text-sm">
      {r ? (
        <>
          <p className="flex items-center gap-2 font-semibold">
            <span className={`rounded-full px-2 py-0.5 text-base ${r.cumpleObligatorios ? (r.puntaje >= 80 ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800") : "bg-slate-100"}`}>
              {r.puntaje} %
            </span>
            compatibilidad con tu perfil
          </p>
          {!r.cumpleObligatorios && <p className="mt-1 text-xs text-red-700">No cumples al menos un requisito obligatorio.</p>}
          {r.confianza === "baja" && <p className="mt-1 text-xs text-suave">La convocatoria trae pocos requisitos legibles: revisa las bases.</p>}
          <ul className="mt-2 space-y-1">
            {r.criterios.slice(0, 8).map((c) => (
              <li
                key={c.clave}
                className="flex items-start gap-2"
                title={c.evidencia ? `Según la convocatoria: «${c.evidencia}»${c.pagina ? ` (pág. ${c.pagina})` : ""}` : undefined}
              >
                <IconoCriterio estado={c.estado} />
                <span>{c.mensaje}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          <Link href="/perfil" className="text-marca underline">Completa tu perfil</Link> para ver tu compatibilidad.
        </p>
      )}
      <div className="mt-3 border-t border-borde pt-3">
        {datos.estado ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <BookmarkCheck className="size-4 text-marca" aria-hidden />
            En tu lista ({datos.estado.replace("_", " ")}) · <Link href="/mis-oportunidades" className="text-marca underline">ver mis postulaciones</Link>
          </p>
        ) : (
          <Button variante="suave" tamano="sm" disabled={pendiente} onClick={() => guardar("guardada")} className="w-full">
            {pendiente ? <Loader2 className="animate-spin" aria-hidden /> : <Bookmark aria-hidden />}
            {pendiente ? "Guardando…" : "Guardar y avisarme antes del cierre"}
          </Button>
        )}
      </div>
    </div>
  );
}
