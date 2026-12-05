import { CheckCircle2, CircleDashed, CircleHelp, XCircle } from "lucide-react";

type EstadoCriterio = "cumple" | "validar" | "sin_evidencia" | "no_cumple";

const CONFIG = {
  cumple: { Icono: CheckCircle2, clase: "text-emerald-600", texto: "Cumples" },
  validar: { Icono: CircleHelp, clase: "text-amber-500", texto: "Por validar" },
  sin_evidencia: { Icono: CircleDashed, clase: "text-slate-400", texto: "Sin datos" },
  no_cumple: { Icono: XCircle, clase: "text-red-600", texto: "No cumples" },
} as const;

/** Icono de estado de un requisito (reemplaza los emojis ✅ 🟡 ⚪ ❌). */
export function IconoCriterio({ estado }: { estado: EstadoCriterio }) {
  const { Icono, clase, texto } = CONFIG[estado];
  return <Icono className={`mt-0.5 size-4 shrink-0 ${clase}`} aria-label={texto} role="img" />;
}
