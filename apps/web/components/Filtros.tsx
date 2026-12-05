import { MODALIDADES, NIVELES, REGIMENES, SECTORES } from "@chambea/core";
import { ArrowDownUp, MapPin, Search, X } from "lucide-react";
import Link from "next/link";
import { AutoEnviar, PanelFiltrosMovil } from "@/components/FiltrosCliente";
import { botonVariantes } from "@/components/ui/button";
import { getCarreras, getProvincias, getRegiones } from "@/lib/consultas";
import { cuantosFiltros, OPCIONES_PUBLICADO, OPCIONES_SUELDO, ordenes, ordenPorDefecto, urlTrabajos, type ValoresFiltro } from "@/lib/filtros";
import { plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

export type { ValoresFiltro };

const campo = "h-10 w-full rounded-lg border border-borde bg-white px-3 text-sm text-tinta focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none disabled:bg-slate-50 disabled:text-suave";

async function catalogos(v: ValoresFiltro) {
  const [regiones, carreras, provincias] = await Promise.all([getRegiones(), getCarreras(), v.region ? getProvincias(v.region) : []]);
  return { regiones, carreras, provincias };
}

/* ------------------------------------------------------------------ */
/* Buscador superior: ¿Qué? + ¿Dónde?                                  */
/* ------------------------------------------------------------------ */

export async function BarraBusqueda({ v }: { v: ValoresFiltro }) {
  const { regiones } = await catalogos(v);
  // Al buscar de nuevo se conservan los demás filtros elegidos
  const conservar = (["carrera", "nivel", "regimen", "sueldo", "modalidad", "sector", "publicado", "orden"] as const).filter((k) => v[k]);
  return (
    <form action="/trabajos" method="get" className="flex flex-col gap-2 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-borde sm:flex-row sm:items-center">
      <label className="flex flex-1 items-center gap-2 rounded-xl px-3 focus-within:bg-fondo">
        <Search className="size-5 shrink-0 text-suave" aria-hidden />
        <span className="sr-only">¿Qué puesto buscas?</span>
        <input
          type="search"
          name="q"
          defaultValue={v.q}
          placeholder="Puesto, carrera o entidad"
          className="h-12 w-full bg-transparent text-base text-tinta placeholder:text-slate-400 focus:outline-none"
        />
      </label>
      <span className="hidden h-8 w-px bg-borde sm:block" aria-hidden />
      <label className="flex items-center gap-2 rounded-xl px-3 focus-within:bg-fondo sm:w-56">
        <MapPin className="size-5 shrink-0 text-suave" aria-hidden />
        <span className="sr-only">¿Dónde?</span>
        <select name="region" defaultValue={v.region ?? ""} className="h-12 w-full bg-transparent text-base text-tinta focus:outline-none">
          <option value="">Todo el Perú</option>
          {regiones.map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.nombre}
            </option>
          ))}
        </select>
      </label>
      {conservar.map((k) => (
        <input key={k} type="hidden" name={k} value={v[k]} />
      ))}
      <button className={botonVariantes({ variante: "accion", tamano: "lg", className: "sm:px-8" })}>Buscar</button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Panel lateral de filtros                                            */
/* ------------------------------------------------------------------ */

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-b border-borde py-4 first:pt-0 last:border-0 [&>legend+*]:clear-both">
      {/* float evita el hueco que los navegadores dejan bajo <legend> */}
      <legend className="float-left mb-2 w-full text-sm font-semibold text-tinta">{titulo}</legend>
      {children}
    </fieldset>
  );
}

/** Opciones de un toque (radio con aspecto de chip): se ven todas sin abrir un desplegable. */
function Chips({ nombre, valor, opciones }: { nombre: string; valor?: string; opciones: readonly (readonly [string, string])[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[["", "Todos"] as const, ...opciones].map(([val, texto]) => (
        <label key={val || "todos"} className="cursor-pointer">
          <input type="radio" name={nombre} value={val} defaultChecked={(valor ?? "") === val} className="peer sr-only" />
          <span className="inline-flex h-8 items-center rounded-full border border-borde bg-white px-3 text-sm text-tinta transition peer-checked:border-marca peer-checked:bg-marca peer-checked:text-white peer-focus-visible:ring-3 peer-focus-visible:ring-marca/30 hover:border-marca">
            {texto}
          </span>
        </label>
      ))}
    </div>
  );
}

export async function PanelFiltros({ v }: { v: ValoresFiltro }) {
  const { regiones, carreras, provincias } = await catalogos(v);
  const activos = cuantosFiltros(v);
  return (
    <PanelFiltrosMovil activos={activos}>
      <form id="form-filtros" action="/trabajos" method="get" className="rounded-xl border border-borde bg-white p-4 lg:sticky lg:top-20">
        {v.q && <input type="hidden" name="q" value={v.q} />}
        {v.orden && <input type="hidden" name="orden" value={v.orden} />}

        <div className="mb-3 hidden items-center justify-between lg:flex">
          <p className="font-bold">Filtros</p>
          {activos > 0 && (
            <Link href={urlTrabajos({ q: v.q, orden: v.orden })} className="text-sm text-marca hover:underline">
              Limpiar
            </Link>
          )}
        </div>

        <Seccion titulo="Ubicación">
          <div className="grid gap-2">
            <select name="region" defaultValue={v.region ?? ""} className={campo} aria-label="Departamento">
              <option value="">Todo el Perú</option>
              {regiones.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.nombre} ({r.total})
                </option>
              ))}
            </select>
            {v.region && (
              <select name="provincia" defaultValue={v.provincia ?? ""} className={campo} aria-label="Provincia">
                <option value="">Todas las provincias</option>
                {provincias.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.nombre} ({p.total})
                  </option>
                ))}
              </select>
            )}
          </div>
        </Seccion>

        <Seccion titulo="Sector">
          <Chips nombre="sector" valor={v.sector} opciones={Object.entries(SECTORES)} />
        </Seccion>

        <Seccion titulo="Tipo de contrato">
          <Chips nombre="regimen" valor={v.regimen} opciones={Object.entries(REGIMENES)} />
        </Seccion>

        <Seccion titulo="Sueldo mínimo">
          <Chips nombre="sueldo" valor={v.sueldo} opciones={OPCIONES_SUELDO} />
        </Seccion>

        <Seccion titulo="Estudios">
          <div className="grid gap-2">
            <select name="nivel" defaultValue={v.nivel ?? ""} className={campo} aria-label="Nivel de estudios">
              <option value="">Cualquier nivel</option>
              {Object.entries(NIVELES).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
            <select name="carrera" defaultValue={v.carrera ?? ""} className={campo} aria-label="Carrera">
              <option value="">Cualquier carrera</option>
              {carreras.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        </Seccion>

        <Seccion titulo="Modalidad">
          <Chips nombre="modalidad" valor={v.modalidad} opciones={Object.entries(MODALIDADES)} />
        </Seccion>

        <Seccion titulo="Publicado">
          <Chips nombre="publicado" valor={v.publicado} opciones={OPCIONES_PUBLICADO} />
        </Seccion>

        {/* En escritorio los cambios se aplican solos; en el celular (o sin JavaScript) con este botón */}
        <button className={botonVariantes({ className: "mt-2 w-full lg:hidden" })}>Ver resultados</button>
        <noscript>
          <button className={botonVariantes({ className: "mt-2 hidden w-full lg:flex" })}>Aplicar filtros</button>
        </noscript>
      </form>
      <AutoEnviar formId="form-filtros" />
    </PanelFiltrosMovil>
  );
}

/* ------------------------------------------------------------------ */
/* Encabezado de resultados: total, filtros activos y orden            */
/* ------------------------------------------------------------------ */

export async function CabeceraResultados({ v, total }: { v: ValoresFiltro; total: number }) {
  const { regiones, carreras, provincias } = await catalogos(v);
  const nombre = <T extends { slug: string; nombre: string }>(lista: T[], slug?: string) => lista.find((x) => x.slug === slug)?.nombre ?? slug;
  const etiqueta = (lista: readonly (readonly [string, string])[], val?: string) => lista.find(([k]) => k === val)?.[1] ?? val;

  const chips: { clave: keyof ValoresFiltro; texto: string }[] = (
    [
      ["q", v.q && `“${v.q}”`],
      ["region", nombre(regiones, v.region)],
      ["provincia", nombre(provincias, v.provincia)],
      ["sector", v.sector && SECTORES[v.sector as keyof typeof SECTORES]],
      ["regimen", v.regimen && REGIMENES[v.regimen as keyof typeof REGIMENES]],
      ["sueldo", etiqueta(OPCIONES_SUELDO, v.sueldo)],
      ["nivel", v.nivel && NIVELES[v.nivel as keyof typeof NIVELES]],
      ["carrera", nombre(carreras, v.carrera)],
      ["modalidad", v.modalidad && MODALIDADES[v.modalidad as keyof typeof MODALIDADES]],
      ["publicado", etiqueta(OPCIONES_PUBLICADO, v.publicado)],
    ] as const
  ).flatMap(([clave, texto]) => (v[clave] && texto ? [{ clave, texto: String(texto) }] : []));

  const orden = v.orden ?? ordenPorDefecto(v.q);
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-suave">
          <strong className="text-base text-tinta">{plural(total, "convocatoria", "convocatorias")}</strong> vigentes
        </p>
        <nav aria-label="Ordenar resultados" className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 text-sm whitespace-nowrap">
          <ArrowDownUp className="mx-1 size-4 shrink-0 text-suave" aria-hidden />
          {ordenes(v.q).map(([k, texto]) => (
            <Link
              key={k}
              href={urlTrabajos(v, { orden: k })}
              aria-current={orden === k ? "true" : undefined}
              className={cn("shrink-0 rounded-md px-2.5 py-1 transition", orden === k ? "bg-white font-semibold text-tinta shadow-sm" : "text-suave hover:text-tinta")}
            >
              {texto}
            </Link>
          ))}
        </nav>
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <Link
              key={c.clave}
              href={urlTrabajos(v, { [c.clave]: undefined })}
              className="inline-flex items-center gap-1 rounded-full bg-marca-claro py-1 pr-2 pl-3 text-sm text-marca-oscuro transition hover:bg-marca-claro/60"
              aria-label={`Quitar filtro ${c.texto}`}
            >
              {c.texto}
              <X className="size-3.5" aria-hidden />
            </Link>
          ))}
          {chips.length > 1 && (
            <Link href="/trabajos" className="text-sm text-suave underline-offset-2 hover:text-marca hover:underline">
              Quitar todos
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
