"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

type Props = {
  cliente: string;
  slot: string;
  /** display = rectángulo adaptable; infeed = nativo dentro de listados; articulo = dentro de texto */
  tipo?: "display" | "infeed" | "articulo";
  layoutKey?: string;
};

/**
 * Bloque de AdSense. Sin cliente/slot configurado no renderiza nada en producción
 * (o un recuadro guía si NEXT_PUBLIC_VER_ESPACIOS_ANUNCIO=1).
 */
export function Anuncio({ cliente, slot, tipo = "display", layoutKey }: Props) {
  const ref = useRef<HTMLModElement>(null);
  const ruta = usePathname();

  useEffect(() => {
    if (!cliente || !slot || !ref.current) return;
    if (ref.current.getAttribute("data-adsbygoogle-status")) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* bloqueador de anuncios o slot ya lleno */
    }
  }, [cliente, slot, ruta]);

  if (!cliente || !slot) {
    // Recuadro guía solo si se pide (NEXT_PUBLIC_VER_ESPACIOS_ANUNCIO=1), para maquetar posiciones.
    if (process.env.NEXT_PUBLIC_VER_ESPACIOS_ANUNCIO === "1") {
      return (
        <div className="anuncio rounded-lg border border-dashed border-amber-400 bg-amber-50 text-xs text-amber-700">
          Anuncio ({tipo}) — configura NEXT_PUBLIC_ADSENSE_CLIENT y el slot
        </div>
      );
    }
    return null;
  }

  const formato =
    tipo === "infeed"
      ? { "data-ad-format": "fluid", "data-ad-layout-key": layoutKey }
      : tipo === "articulo"
        ? { "data-ad-format": "fluid", "data-ad-layout": "in-article", style: { display: "block", textAlign: "center" as const } }
        : { "data-ad-format": "auto", "data-full-width-responsive": "true" };

  return (
    <div className="anuncio" aria-label="Publicidad">
      <span className="anuncio-etiqueta">Publicidad</span>
      <ins
        key={ruta}
        ref={ref}
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={cliente}
        data-ad-slot={slot}
        {...formato}
      />
    </div>
  );
}
