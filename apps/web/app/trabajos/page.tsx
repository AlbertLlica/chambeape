import type { Metadata } from "next";
import { NIVELES, REGIMENES, type NivelClave, type RegimenClave } from "@chambea/core";
import { BarraBusqueda, CabeceraResultados, PanelFiltros, type ValoresFiltro } from "@/components/Filtros";
import { Paginacion } from "@/components/Paginacion";
import { AnuncioTop } from "@/components/Publicidad";
import { Migas } from "@/components/Seo";
import { Alert } from "@/components/ui/alert";
import { cuantosFiltros } from "@/lib/filtros";
import { ListaConvocatorias } from "@/components/Tarjeta";
import { buscar, type Orden } from "@/lib/consultas";
import { plural } from "@/lib/formato";
import { anioActual } from "@/lib/site";

type SP = Promise<Record<string, string | string[] | undefined>>;

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

function leer(sp: Awaited<SP>) {
  const nivel = uno(sp.nivel);
  const regimen = uno(sp.regimen);
  const orden = uno(sp.orden);
  const q = uno(sp.q)?.slice(0, 80);
  // Con texto de búsqueda, lo más útil es ver primero lo más parecido; sin texto, lo que cierra antes.
  const ordenDefecto: Orden = q ? "relevancia" : "cierre";
  const validos = q ? ["relevancia", "cierre", "recientes", "sueldo"] : ["cierre", "recientes", "sueldo"];
  return {
    q,
    region: uno(sp.region),
    carrera: uno(sp.carrera),
    nivel: nivel && nivel in NIVELES ? (nivel as NivelClave) : undefined,
    regimen: regimen && regimen in REGIMENES ? (regimen as RegimenClave) : undefined,
    sueldoMin: Number(uno(sp.sueldo)) || undefined,
    provincia: uno(sp.provincia),
    modalidad: (["presencial", "hibrido", "remoto"] as const).find((m) => m === uno(sp.modalidad)),
    sector: (["publica", "privada"] as const).find((m) => m === uno(sp.sector)),
    publicadoDias: Math.min(60, Number(uno(sp.publicado)) || 0) || undefined,
    orden: (validos.includes(orden ?? "") ? orden : ordenDefecto) as Orden,
    ordenDefecto,
    pagina: Math.max(1, Math.min(500, Number(uno(sp.pagina)) || 1)),
  };
}

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const f = leer(await searchParams);
  const conFiltros = Boolean(f.q || f.region || f.carrera || f.nivel || f.regimen || f.sueldoMin || f.provincia || f.modalidad || f.sector || f.publicadoDias);
  return {
    title: f.q ? `Convocatorias de "${f.q}"` : `Convocatorias de trabajo ${anioActual()} en Perú`,
    description: "Busca convocatorias CAS, 276, 728, prácticas y empleos privados vigentes en todo el Perú.",
    alternates: { canonical: "/trabajos" },
    // Las combinaciones de filtros no se indexan: las versiones indexables son las landings /trabajos/[region]/[carrera].
    robots: conFiltros || f.pagina > 1 ? { index: false, follow: true } : undefined,
  };
}

export default async function Trabajos({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = leer(sp);
  const exacta = await buscar(f);
  // Sin resultados por un error de tipeo ("enfermra"): segundo intento tolerante
  const aproximada = exacta.total === 0 && f.q && f.q.length >= 4 ? await buscar({ ...f, tolerante: true }) : null;
  const r = aproximada?.total ? aproximada : exacta;

  const href = (p: number) => {
    const u = new URLSearchParams();
    for (const k of ["q", "region", "provincia", "carrera", "nivel", "regimen", "sueldo", "modalidad", "sector", "publicado", "orden"]) {
      const v = uno(sp[k]);
      if (v) u.set(k, v);
    }
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/trabajos?${s}` : "/trabajos";
  };

  const v: ValoresFiltro = {
    q: f.q,
    region: f.region,
    provincia: f.provincia,
    carrera: f.carrera,
    nivel: f.nivel,
    regimen: f.regimen,
    sueldo: uno(sp.sueldo),
    modalidad: f.modalidad,
    sector: f.sector,
    publicado: uno(sp.publicado),
    orden: f.orden === f.ordenDefecto ? undefined : f.orden,
  };

  return (
    <>
      <section className="border-b border-borde bg-gradient-to-b from-marca-claro/50 to-fondo">
        <div className="contenedor pt-4 pb-6">
          <Migas items={[{ nombre: "Trabajos", href: "/trabajos" }]} />
          <h1 className="mb-4 text-2xl font-bold md:text-3xl">{f.q ? `Convocatorias para “${f.q}”` : `Convocatorias de trabajo ${anioActual()}`}</h1>
          <BarraBusqueda v={v} />
        </div>
      </section>

      <div className="contenedor grid grid-cols-1 gap-6 py-6 lg:grid-cols-[272px_minmax(0,1fr)]">
        <aside aria-label="Filtros">
          <PanelFiltros v={v} />
        </aside>
        <div className="min-w-0">
          <CabeceraResultados v={v} total={r.total} />
          {aproximada?.total ? (
            <Alert tono="info" className="mb-4">
              No encontramos resultados exactos para <strong>“{f.q}”</strong>. Te mostramos convocatorias con palabras parecidas; revisa si está bien escrito.
            </Alert>
          ) : null}
          {r.total === 0 && f.q && (
            <Alert tono="info" className="mb-4">
              <p>
                No hay convocatorias vigentes para <strong>“{f.q}”</strong>
                {cuantosFiltros(v) > 0 ? " con los filtros elegidos" : ""}.
              </p>
              <p className="mt-1">Prueba con una palabra más general (por ejemplo «asistente» en vez de «asistente administrativo II»){cuantosFiltros(v) > 0 ? " o quita algún filtro" : ""}, o crea una alerta y te avisamos cuando salga.</p>
            </Alert>
          )}
          <AnuncioTop />
          <ListaConvocatorias items={r.items} />
          <Paginacion pagina={r.pagina} paginas={r.paginas} href={href} />
          {r.total > 0 && <p className="mt-4 text-center text-xs text-suave">{plural(r.total, "convocatoria vigente", "convocatorias vigentes")} en total</p>}
        </div>
      </div>
    </>
  );
}
