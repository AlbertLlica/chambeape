import { cva, type VariantProps } from "class-variance-authority";
import { AlertTriangle, CheckCircle2, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const avisoVariantes = cva("flex gap-3 rounded-xl border p-4 text-sm [&>svg]:mt-0.5 [&>svg]:size-5 [&>svg]:shrink-0", {
  variants: {
    tono: {
      exito: "border-emerald-200 bg-emerald-50 text-emerald-900 [&>svg]:text-emerald-600",
      aviso: "border-amber-200 bg-amber-50 text-amber-900 [&>svg]:text-amber-600",
      info: "border-sky-200 bg-sky-50 text-sky-900 [&>svg]:text-sky-600",
    },
  },
  defaultVariants: { tono: "info" },
});

const ICONOS: Record<"exito" | "aviso" | "info", LucideIcon> = { exito: CheckCircle2, aviso: AlertTriangle, info: Info };

/** Mensaje destacado con icono (patrón Alert de shadcn/ui). */
export function Alert({ className, tono, children, ...props }: React.ComponentProps<"div"> & VariantProps<typeof avisoVariantes>) {
  const Icono = ICONOS[tono ?? "info"];
  return (
    <div role="status" className={cn(avisoVariantes({ tono }), className)} {...props}>
      <Icono aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
