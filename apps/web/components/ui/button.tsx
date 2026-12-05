import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Estilos de botón (patrón shadcn/ui). Se aplican también a <Link> y <a> con `botonVariantes()`,
 * así un enlace que actúa como botón se ve igual que un <button>.
 */
export const botonVariantes = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-all outline-none focus-visible:ring-3 focus-visible:ring-marca/40 disabled:pointer-events-none disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variante: {
        /** Acción principal de la marca */
        primario: "bg-marca text-white shadow-sm hover:bg-marca-oscuro",
        /** Acción que más importa en la página (buscar, ir a la convocatoria oficial) */
        accion: "bg-acento text-white shadow-sm hover:bg-acento-oscuro focus-visible:ring-acento/40",
        contorno: "border border-borde bg-white text-tinta shadow-xs hover:border-marca hover:text-marca",
        suave: "bg-marca-claro text-marca-oscuro hover:bg-marca-claro/70",
        fantasma: "text-tinta hover:bg-slate-100",
        enlace: "h-auto px-0 text-marca underline-offset-4 hover:underline",
        /** Compartir por WhatsApp: verde oficial de la marca */
        whatsapp: "bg-whatsapp text-white shadow-sm hover:bg-whatsapp-oscuro focus-visible:ring-whatsapp/40",
        /** Sobre fondos de color (cabecera del hero) */
        translucido: "bg-white/15 text-white hover:bg-white/25",
      },
      tamano: {
        sm: "h-8 px-3 text-sm",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icono: "size-10",
      },
    },
    defaultVariants: { variante: "primario", tamano: "md" },
  },
);

export type VariantesBoton = VariantProps<typeof botonVariantes>;

export function Button({ className, variante, tamano, ...props }: React.ComponentProps<"button"> & VariantesBoton) {
  return <button className={cn(botonVariantes({ variante, tamano }), className)} {...props} />;
}
