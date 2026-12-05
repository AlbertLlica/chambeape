import { MODALIDADES, NIVELES, REGIMENES } from "@chambea/core";
import { Banknote, Building2, CalendarClock, ChevronRight, Clock, MapPin, SearchX, Sparkles, Star, Users } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Fragment } from "react";
import type { Tarjeta as TarjetaT } from "@/lib/consultas";
import { estadoCierre, fechaCorta, soles, tituloCorto } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { anuncios } from "@/lib/site";
import { AnuncioInFeed } from "./Publicidad";

export function Iniciales({ nombre, siglas, logoUrl, grande }: { nombre: string; siglas?: string | null; logoUrl?: string | null; grande?: boolean }) {
  const tam = grande ? "h-16 w-16 text-lg" : "h-11 w-11 text-xs";
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt={nombre} loading="lazy" className={`${tam} shrink-0 rounded-lg border border-borde bg-white object-contain`} />;
  }
  const ini =
    siglas?.slice(0, 4) ||
    nombre
      .split(/\s+/)
      .filter((p) => p.length > 2 && p[0] === p[0].toUpperCase())
      .slice(0, 3)
      .map((p) => p[0])
      .join("");
  return (
    <span className={`${tam} flex shrink-0 items-center justify-center rounded-lg bg-marca-claro font-bold text-marca-oscuro`} aria-hidden>
      {ini || "•"}
    </span>
  );
}

export function TarjetaConvocatoria({ c }: { c: TarjetaT }) {
  const e = estadoCierre(c.fechaCierre);
  const nueva = c.fechaPublicacion ? esReciente(c.fechaPublicacion) : false;
  const corto = tituloCorto(c.titulo);
  return (
    <article
      className={cn(
        "group relative flex min-w-0 gap-3 rounded-xl border bg-white p-4 shadow-xs transition hover:border-marca hover:shadow-md sm:gap-4",
        c.destacada ? "border-acento ring-1 ring-acento/30" : "border-borde",
      )}
    >
      <Iniciales nombre={c.institucion} siglas={c.institucionSiglas} logoUrl={c.logoUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 text-base leading-snug font-semibold text-tinta sm:text-lg">
            {/* El enlace cubre toda la tarjeta: lleva a la ficha interna, no fuera del sitio */}
            <Link href={`/convocatoria/${c.slug}`} title={corto !== c.titulo ? c.titulo : undefined} className="after:absolute after:inset-0 group-hover:text-marca">
              {corto}
            </Link>
          </h3>
          <Badge tono={e.tono} className="hidden sm:inline-flex">
            <Clock aria-hidden />
            {e.texto}
          </Badge>
        </div>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-suave">
          <Building2 className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{c.institucion}</span>
        </p>

        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <li className={cn("flex items-center gap-1.5", c.sueldo ? "font-semibold text-emerald-700" : "text-suave")}>
            <Banknote className="size-4 shrink-0" aria-hidden />
            {c.sueldo ? `${soles(c.sueldo)} al mes` : "Sueldo en las bases"}
          </li>
          <li className="flex items-center gap-1.5 text-slate-700">
            <MapPin className="size-4 shrink-0 text-suave" aria-hidden />
            {c.region}
          </li>
          {c.fechaCierre && (
            <li className="flex items-center gap-1.5 text-slate-700">
              <CalendarClock className="size-4 shrink-0 text-suave" aria-hidden />
              Cierra el {fechaCorta(c.fechaCierre)}
            </li>
          )}
          {c.vacantes && c.vacantes > 1 && (
            <li className="flex items-center gap-1.5 text-slate-700">
              <Users className="size-4 shrink-0 text-suave" aria-hidden />
              {c.vacantes} vacantes
            </li>
          )}
        </ul>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tono={e.tono} className="sm:hidden">
            <Clock aria-hidden />
            {e.texto}
          </Badge>
          {c.destacada && (
            <Badge tono="destacada">
              <Star aria-hidden />
              Destacada
            </Badge>
          )}
          {nueva && (
            <Badge tono="marca">
              <Sparkles aria-hidden />
              Nueva
            </Badge>
          )}
          <Badge>{REGIMENES[c.regimen]}</Badge>
          {c.nivel !== "sin_requisito" && <Badge>{NIVELES[c.nivel]}</Badge>}
          {c.modalidad !== "presencial" && <Badge>{MODALIDADES[c.modalidad]}</Badge>}
        </div>
      </div>
      <ChevronRight className="hidden size-5 shrink-0 self-center text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-marca sm:block" aria-hidden />
    </article>
  );
}

/** Publicada hace 2 días o menos. */
function esReciente(fecha: string) {
  return Date.now() - Date.parse(`${fecha}T00:00:00-05:00`) <= 2 * 864e5;
}

/** Lista de tarjetas con un anuncio in-feed cada N elementos. */
export function ListaConvocatorias({ items, conAnuncios = true }: { items: TarjetaT[]; conAnuncios?: boolean }) {
  if (!items.length) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-borde bg-white p-8 text-center text-suave">
        <SearchX className="size-8 text-slate-300" aria-hidden />
        <p>No hay convocatorias vigentes con estos filtros.</p>
        <Link href="/trabajos" className="text-sm font-semibold text-marca hover:underline">Ver todas las convocatorias</Link>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {items.map((c, i) => (
        <Fragment key={c.id}>
          <TarjetaConvocatoria c={c} />
          {conAnuncios && (i + 1) % anuncios.cadaN === 0 && i < items.length - 1 && <AnuncioInFeed />}
        </Fragment>
      ))}
    </div>
  );
}
