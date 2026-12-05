"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * En escritorio aplica los filtros apenas cambia una opción. En el celular no: ahí el usuario
 * elige varios y pulsa "Ver resultados" (sin JavaScript, el botón hace lo mismo).
 */
export function AutoEnviar({ formId }: { formId: string }) {
  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    const alCambiar = (ev: Event) => {
      const campo = ev.target as HTMLInputElement | HTMLSelectElement;
      // La provincia elegida pertenece al departamento anterior
      if (campo.name === "region") {
        const prov = form.elements.namedItem("provincia") as HTMLSelectElement | null;
        if (prov) prov.value = "";
      }
      if (window.matchMedia("(min-width: 1024px)").matches) form.requestSubmit();
    };
    form.addEventListener("change", alCambiar);
    return () => form.removeEventListener("change", alCambiar);
  }, [formId]);
  return null;
}

/**
 * En el celular los filtros quedan detrás de un botón, para que lo primero que se vea sean las ofertas.
 * En escritorio el panel siempre está visible a la izquierda.
 */
export function PanelFiltrosMovil({ activos, children }: { activos: number; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    document.body.style.overflow = abierto ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [abierto]);
  return (
    <>
      <Button variante="contorno" className="lg:hidden" onClick={() => setAbierto(true)} aria-expanded={abierto} aria-controls="panel-filtros">
        <SlidersHorizontal aria-hidden />
        Filtros
        {activos > 0 && <span className="rounded-full bg-marca px-1.5 text-xs text-white">{activos}</span>}
      </Button>
      {abierto && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setAbierto(false)} aria-hidden />}
      <div
        id="panel-filtros"
        className={`${abierto ? "fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl" : "hidden"} lg:static lg:block lg:max-h-none lg:overflow-visible lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none`}
      >
        {abierto && (
          <div className="mb-3 flex items-center justify-between lg:hidden">
            <p className="text-lg font-bold">Filtros</p>
            <Button variante="fantasma" tamano="icono" onClick={() => setAbierto(false)} aria-label="Cerrar filtros">
              <X aria-hidden />
            </Button>
          </div>
        )}
        {children}
      </div>
    </>
  );
}
