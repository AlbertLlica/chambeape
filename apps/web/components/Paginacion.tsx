import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { botonVariantes } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = { pagina: number; paginas: number; href: (p: number) => string };

/** Paginación con URLs reales: cada página es indexable y cuenta como página vista. */
export function Paginacion({ pagina, paginas, href }: Props) {
  if (paginas <= 1) return null;
  const desde = Math.max(1, pagina - 2);
  const hasta = Math.min(paginas, pagina + 2);
  const nums = Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
  const num = cn(botonVariantes({ variante: "contorno" }), "min-w-10 px-3 font-medium");
  return (
    <nav aria-label="Páginas" className="mt-6 flex flex-wrap items-center justify-center gap-2">
      {pagina > 1 && (
        <Link rel="prev" href={href(pagina - 1)} className={botonVariantes({ variante: "contorno" })}>
          <ChevronLeft aria-hidden />
          Anterior
        </Link>
      )}
      {desde > 1 && (
        <Link href={href(1)} className={num}>
          1
        </Link>
      )}
      {nums.map((n) =>
        n === pagina ? (
          <span key={n} aria-current="page" className={cn(botonVariantes(), "min-w-10 px-3")}>
            {n}
          </span>
        ) : (
          <Link key={n} href={href(n)} className={num}>
            {n}
          </Link>
        ),
      )}
      {hasta < paginas && <span className="text-suave">… {paginas}</span>}
      {pagina < paginas && (
        <Link rel="next" href={href(pagina + 1)} className={botonVariantes({ variante: "contorno" })}>
          Siguiente
          <ChevronRight aria-hidden />
        </Link>
      )}
    </nav>
  );
}
