import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const insigniaVariantes = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      tono: {
        neutro: "bg-slate-100 text-slate-700",
        marca: "bg-marca-claro text-marca-oscuro",
        urgente: "bg-red-100 text-red-700",
        pronto: "bg-amber-100 text-amber-800",
        ok: "bg-emerald-100 text-emerald-800",
        vencida: "bg-slate-200 text-slate-600",
        gris: "bg-slate-100 text-slate-600",
        destacada: "bg-acento font-semibold text-white",
      },
    },
    defaultVariants: { tono: "neutro" },
  },
);

export function Badge({ className, tono, ...props }: React.ComponentProps<"span"> & VariantProps<typeof insigniaVariantes>) {
  return <span className={cn(insigniaVariantes({ tono }), className)} {...props} />;
}
