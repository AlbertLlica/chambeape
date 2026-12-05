"use client";

import { ExternalLink } from "lucide-react";
import { botonVariantes, type VariantesBoton } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Enlace a la convocatoria oficial. Pasa por /ir/:id para contar el clic y lo registra en GA4. */
export function BotonSalida({
  id,
  titulo,
  children,
  className,
  tamano = "lg",
}: {
  id: number;
  titulo: string;
  children: React.ReactNode;
  className?: string;
  tamano?: VariantesBoton["tamano"];
}) {
  return (
    <a
      href={`/ir/${id}`}
      target="_blank"
      rel="nofollow noopener"
      onClick={() => window.gtag?.("event", "click_oficial", { convocatoria_id: id, convocatoria: titulo })}
      className={cn(botonVariantes({ variante: "accion", tamano }), className)}
    >
      {children}
      <ExternalLink aria-hidden />
    </a>
  );
}
