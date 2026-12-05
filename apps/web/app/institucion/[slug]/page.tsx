import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AnuncioTop } from "@/components/Publicidad";
import { Migas } from "@/components/Seo";
import { Iniciales, ListaConvocatorias } from "@/components/Tarjeta";
import { buscar, getInstitucion } from "@/lib/consultas";
import { plural } from "@/lib/formato";
import { anioActual } from "@/lib/site";

export const revalidate = 1800;
export const generateStaticParams = async () => [];

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const i = await getInstitucion((await params).slug);
  if (!i) return {};
  return {
    title: `Convocatorias ${i.siglas ?? i.nombre} ${anioActual()}: trabajos y prácticas vigentes`,
    description: `Todas las convocatorias vigentes de ${i.nombre}: puestos, sueldos, requisitos y fechas de cierre.`,
    alternates: { canonical: `/institucion/${i.slug}` },
  };
}

export default async function Institucion({ params }: { params: Params }) {
  const i = await getInstitucion((await params).slug);
  if (!i) notFound();
  const r = await buscar({ institucionId: i.id, porPagina: 50 });
  return (
    <div className="contenedor py-6">
      <Migas items={[{ nombre: "Trabajos", href: "/trabajos" }, { nombre: i.nombre, href: `/institucion/${i.slug}` }]} />
      <header className="flex items-center gap-4">
        <Iniciales nombre={i.nombre} siglas={i.siglas} logoUrl={i.logoUrl} grande />
        <div>
          <h1 className="text-2xl font-bold">Convocatorias {i.nombre} {anioActual()}</h1>
          <p className="text-sm text-suave">
            {plural(r.total, "convocatoria vigente", "convocatorias vigentes")}
            {i.region ? ` · ${i.region}` : ""}
            {i.web && (
              <> · <a href={i.web} target="_blank" rel="nofollow noopener" className="text-marca underline">Web oficial</a></>
            )}
          </p>
        </div>
      </header>
      <AnuncioTop />
      <ListaConvocatorias items={r.items} />
    </div>
  );
}
