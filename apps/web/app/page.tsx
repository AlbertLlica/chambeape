import {
  ArrowRight,
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  Clock,
  GraduationCap,
  HardHat,
  HeartPulse,
  Hourglass,
  MapPin,
  Search,
  Sparkles,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { FormAlerta } from "@/components/FormAlerta";
import { botonVariantes } from "@/components/ui/button";
import { AnuncioTop } from "@/components/Publicidad";
import { ListaConvocatorias } from "@/components/Tarjeta";
import { buscar, estadisticas, getCarreras, getRegiones } from "@/lib/consultas";
import { plural } from "@/lib/formato";
import { anioActual, enBuild, sitio } from "@/lib/site";
import { GUIAS } from "@/contenido/guias";

export const revalidate = 600;

export const metadata = {
  title: { absolute: `Convocatorias de trabajo ${anioActual()} en Perú: CAS, prácticas y empleo | ${sitio.nombre}` },
  alternates: { canonical: "/" },
};

const ATAJOS = [
  { texto: "Cierran pronto", href: "/trabajos?orden=cierre", Icono: Hourglass },
  { texto: "Prácticas", href: "/trabajos?regimen=practicas", Icono: GraduationCap },
  { texto: "Secundaria completa", href: "/trabajos?nivel=secundaria", Icono: BookOpen },
  { texto: "Técnicos", href: "/trabajos?nivel=tecnico", Icono: Wrench },
  { texto: "Más de S/ 3,000", href: "/trabajos?sueldo=3000&orden=sueldo", Icono: Banknote },
  { texto: "Salud", href: "/trabajos?q=salud", Icono: HeartPulse },
  { texto: "Minería", href: "/trabajos?q=minero", Icono: HardHat },
];

export default async function Inicio() {
  // En `next build` (Docker) no hay BD: se genera vacía y se revalida al arrancar.
  const vacio = enBuild();
  const [stats, recientes, cierran, regiones, carreras] = vacio
    ? [{ vigentes: 0, cierranHoy: 0, instituciones: 0 }, { items: [] }, { items: [] }, [], []]
    : await Promise.all([
        estadisticas(),
        buscar({ orden: "recientes", porPagina: 8 }),
        buscar({ orden: "cierre", porPagina: 6 }),
        getRegiones(),
        getCarreras(),
      ]);

  return (
    <>
      <section className="bg-gradient-to-br from-marca to-marca-oscuro text-white">
        <div className="contenedor py-10 md:py-14">
          <h1 className="text-3xl font-extrabold leading-tight md:text-4xl">Convocatorias de trabajo en todo el Perú</h1>
          <p className="mt-2 max-w-2xl text-marca-claro">
            Estado y empresas privadas, actualizadas todos los días. Encuentra tu chamba por región, carrera y sueldo.
          </p>
          <form action="/trabajos" className="mt-6 flex max-w-2xl gap-2 rounded-xl bg-white p-1.5 shadow-lg">
            <label className="flex flex-1 items-center gap-2 pl-3">
              <Search className="size-5 shrink-0 text-suave" aria-hidden />
              <input
                name="q"
                type="search"
                placeholder="¿Qué puesto buscas? Ej: enfermera, chofer, contador"
                className="w-full bg-transparent py-2.5 text-tinta placeholder:text-slate-400 focus:outline-none"
                aria-label="Buscar convocatorias"
              />
            </label>
            <button className={botonVariantes({ variante: "accion", tamano: "lg", className: "px-5" })}>
              <Search className="sm:hidden" aria-hidden />
              <span className="hidden sm:inline">Buscar</span>
            </button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2">
            {ATAJOS.map(({ texto, href, Icono }) => (
              <Link key={href} href={href} className={botonVariantes({ variante: "translucido", tamano: "sm", className: "rounded-full font-medium" })}>
                <Icono aria-hidden />
                {texto}
              </Link>
            ))}
          </div>
          <dl className="mt-8 grid max-w-xl grid-cols-3 gap-4">
            {[
              { t: "Vigentes", v: stats.vigentes.toLocaleString("es-PE"), Icono: Briefcase },
              { t: "Cierran hoy", v: stats.cierranHoy, Icono: Clock },
              { t: "Entidades", v: stats.instituciones, Icono: Building2 },
            ].map(({ t, v, Icono }) => (
              <div key={t} className="rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
                <dt className="flex items-center gap-1.5 text-xs text-marca-claro"><Icono className="size-3.5" aria-hidden />{t}</dt>
                <dd className="mt-1 text-2xl font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="contenedor pt-6">
        <AnuncioTop />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div>
            <section>
              <div className="mb-3 flex items-end justify-between">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                  <Hourglass className="size-5 text-acento" aria-hidden />
                  Cierran pronto
                </h2>
                <Link href="/trabajos?orden=cierre" className={botonVariantes({ variante: "enlace" })}>
                  Ver todas
                  <ArrowRight aria-hidden />
                </Link>
              </div>
              <ListaConvocatorias items={cierran.items} conAnuncios={false} />
            </section>
            <section className="mt-10">
              <div className="mb-3 flex items-end justify-between">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                  <Sparkles className="size-5 text-marca" aria-hidden />
                  Nuevas convocatorias
                </h2>
                <Link href="/trabajos?orden=recientes" className={botonVariantes({ variante: "enlace" })}>
                  Ver todas
                  <ArrowRight aria-hidden />
                </Link>
              </div>
              <ListaConvocatorias items={recientes.items} />
            </section>
          </div>
          <aside className="space-y-6">
            <FormAlerta regiones={regiones} carreras={carreras} compacto />
            <section className="rounded-xl border border-borde bg-white p-4">
              <h2 className="mb-3 flex items-center gap-2 font-bold">
                <BookOpen className="size-4 text-marca" aria-hidden />
                Guías para postular
              </h2>
              <ul className="space-y-2 text-sm">
                {GUIAS.slice(0, 5).map((g) => (
                  <li key={g.slug}>
                    <Link href={`/guias/${g.slug}`} className="group flex items-start gap-1.5 hover:text-marca">
                      <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-suave group-hover:text-marca" aria-hidden />
                      {g.titulo}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>

        <section className="mt-12" id="regiones">
          <h2 className="mb-4 text-xl font-bold">Trabajos por región</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {regiones.map((r) => (
              <li key={r.slug}>
                <Link href={`/trabajos/${r.slug}`} className="flex items-center justify-between gap-2 rounded-lg border border-borde bg-white px-3 py-2 text-sm transition hover:border-marca hover:text-marca">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <MapPin className="size-3.5 shrink-0 text-suave" aria-hidden />
                    <span className="truncate">{r.nombre}</span>
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 text-xs text-suave">{r.total}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-suave">{plural(stats.vigentes, "convocatoria vigente", "convocatorias vigentes")} en total.</p>
        </section>
      </div>
    </>
  );
}
