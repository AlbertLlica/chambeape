import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormAlerta } from "@/components/FormAlerta";
import { Paginacion } from "@/components/Paginacion";
import { AnuncioTop } from "@/components/Publicidad";
import { Migas } from "@/components/Seo";
import { ListaConvocatorias } from "@/components/Tarjeta";
import { buscar, carrerasEnRegion, getCarrera, getCarreras, getRegion, getRegiones, resumenLanding } from "@/lib/consultas";
import { plural, soles } from "@/lib/formato";
import { anioActual } from "@/lib/site";

// ISR: cada landing se genera la primera vez que alguien la visita y se refresca cada 15 min.
export const revalidate = 900;
export const generateStaticParams = async () => [];

type Params = Promise<{ region: string; resto?: string[] }>;

/** /trabajos/[region] · /pagina/N · /[carrera] · /[carrera]/pagina/N */
function interpretar(resto: string[] = []) {
  const esNum = (s?: string) => !!s && /^\d{1,4}$/.test(s) && Number(s) > 1;
  if (resto.length === 0) return { carrera: undefined, pagina: 1 };
  if (resto.length === 1 && resto[0] !== "pagina") return { carrera: resto[0], pagina: 1 };
  if (resto.length === 2 && resto[0] === "pagina" && esNum(resto[1])) return { carrera: undefined, pagina: Number(resto[1]) };
  if (resto.length === 3 && resto[1] === "pagina" && esNum(resto[2])) return { carrera: resto[0], pagina: Number(resto[2]) };
  return null;
}

async function cargar(params: Params) {
  const { region: regionSlug, resto } = await params;
  const ruta = interpretar(resto);
  if (!ruta) notFound();
  const [region, carrera] = await Promise.all([getRegion(regionSlug), ruta.carrera ? getCarrera(ruta.carrera) : null]);
  if (!region || (ruta.carrera && !carrera)) notFound();
  const base = `/trabajos/${region.slug}${carrera ? `/${carrera.slug}` : ""}`;
  const lugar = region.slug === "nacional" ? "a nivel nacional" : `en ${region.nombre}`;
  const titulo = `Trabajos ${carrera ? `de ${carrera.nombre} ` : ""}${lugar} ${anioActual()}`;
  return { region, carrera, pagina: ruta.pagina, base, titulo, lugar };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { titulo, base, pagina, region, carrera } = await cargar(params);
  const url = pagina > 1 ? `${base}/pagina/${pagina}` : base;
  return {
    title: `${titulo}: convocatorias vigentes${pagina > 1 ? ` (página ${pagina})` : ""}`,
    description: `Convocatorias CAS, prácticas y empleo ${carrera ? `para ${carrera.nombre} ` : ""}en ${region.nombre}: sueldos, requisitos y fechas de cierre. Actualizado todos los días.`,
    alternates: { canonical: url },
  };
}

export default async function LandingRegion({ params }: { params: Params }) {
  const { region, carrera, pagina, base, titulo, lugar } = await cargar(params);
  const filtro = { region: region.slug, carrera: carrera?.slug };
  const [r, resumen, carrerasRegion, regiones, carreras] = await Promise.all([
    buscar({ ...filtro, pagina }),
    resumenLanding(filtro),
    carrerasEnRegion(region.slug),
    getRegiones(),
    getCarreras(),
  ]);
  if (pagina > r.paginas) notFound();

  const migas = [
    { nombre: "Trabajos", href: "/trabajos" },
    { nombre: region.nombre, href: `/trabajos/${region.slug}` },
    ...(carrera ? [{ nombre: carrera.nombre, href: base }] : []),
  ];

  return (
    <div className="contenedor py-6">
      <Migas items={migas} />
      <h1 className="text-2xl font-bold md:text-3xl">{titulo}</h1>

      {pagina === 1 && (
        // Introducción generada con datos reales: cada landing tiene contenido propio.
        <div className="prosa mt-2 max-w-3xl text-sm text-slate-700">
          {resumen.total > 0 ? (
            <p>
              Hoy hay <strong>{plural(resumen.total, "convocatoria vigente", "convocatorias vigentes")}</strong>
              {carrera ? ` para ${carrera.nombre}` : ""} {lugar}
              {resumen.cierranSemana > 0 && <>, de las cuales <strong>{resumen.cierranSemana} cierran en los próximos 7 días</strong></>}.
              {resumen.sueldoProm ? <> El sueldo promedio publicado es de <strong>{soles(resumen.sueldoProm)}</strong> y el más alto llega a {soles(resumen.sueldoMax)}.</> : null}
              {resumen.instituciones.length > 0 && (
                <> Las entidades con más plazas son{" "}
                  {resumen.instituciones.map((i, n) => (
                    <span key={i.slug}>
                      {n > 0 && (n === resumen.instituciones.length - 1 ? " y " : ", ")}
                      <Link href={`/institucion/${i.slug}`}>{i.nombre}</Link> ({i.n})
                    </span>
                  ))}.
                </>
              )}
            </p>
          ) : (
            <p>
              En este momento no hay convocatorias vigentes{carrera ? ` para ${carrera.nombre}` : ""} {lugar}. Crea una alerta gratuita y te avisamos apenas se publique una nueva.
            </p>
          )}
        </div>
      )}

      <AnuncioTop />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <ListaConvocatorias items={r.items} />
          <Paginacion pagina={r.pagina} paginas={r.paginas} href={(p) => (p > 1 ? `${base}/pagina/${p}` : base)} />
        </div>
        <aside className="space-y-6">
          <FormAlerta regiones={regiones} carreras={carreras} regionInicial={region.slug} carreraInicial={carrera?.slug} titulo={`Alertas de empleo ${lugar}`} compacto />
          {!carrera && carrerasRegion.length > 0 && (
            <section className="rounded-xl border border-borde bg-white p-4">
              <h2 className="mb-2 font-bold">Por carrera {lugar}</h2>
              <ul className="space-y-1 text-sm">
                {carrerasRegion.map((c) => (
                  <li key={c.slug} className="flex justify-between">
                    <Link href={`/trabajos/${region.slug}/${c.slug}`} className="hover:text-marca">{c.nombre}</Link>
                    <span className="text-suave">{c.n}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="rounded-xl border border-borde bg-white p-4">
            <h2 className="mb-2 font-bold">Otras regiones</h2>
            <ul className="grid grid-cols-2 gap-1 text-sm">
              {regiones.filter((x) => x.slug !== region.slug && x.total > 0).map((x) => (
                <li key={x.slug}><Link href={`/trabajos/${x.slug}${carrera ? `/${carrera.slug}` : ""}`} className="hover:text-marca">{x.nombre}</Link></li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
