import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnuncioArticulo, AnuncioTop } from "@/components/Publicidad";
import { JsonLd, Migas } from "@/components/Seo";
import { GUIAS, getGuia } from "@/contenido/guias";
import { fechaLarga } from "@/lib/formato";
import { Markdown } from "@/lib/markdown";
import { sitio } from "@/lib/site";

export const dynamicParams = false;
export const generateStaticParams = () => GUIAS.map((g) => ({ slug: g.slug }));

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const g = getGuia((await params).slug);
  if (!g) return {};
  return { title: g.titulo, description: g.descripcion, alternates: { canonical: `/guias/${g.slug}` }, openGraph: { type: "article", title: g.titulo } };
}

export default async function GuiaPagina({ params }: { params: Params }) {
  const g = getGuia((await params).slug);
  if (!g) notFound();
  // El anuncio "in-article" va tras el 2º bloque de sección (zona de lectura con buena visibilidad).
  const secciones = g.cuerpo.trim().split(/\n(?=## )/);
  const otras = GUIAS.filter((x) => x.slug !== g.slug).slice(0, 4);
  return (
    <div className="contenedor max-w-3xl py-6">
      <Migas items={[{ nombre: "Guías", href: "/guias" }, { nombre: g.titulo, href: `/guias/${g.slug}` }]} />
      <JsonLd
        datos={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: g.titulo,
          description: g.descripcion,
          dateModified: g.actualizado,
          author: { "@type": "Organization", name: sitio.nombre },
          publisher: { "@type": "Organization", name: sitio.nombre },
        }}
      />
      <article className="prosa">
        <h1 className="text-3xl font-bold leading-tight">{g.titulo}</h1>
        <p className="text-sm text-suave">Actualizado el {fechaLarga(g.actualizado)}</p>
        {secciones.map((s, i) => (
          <div key={i}>
            <Markdown texto={s} />
            {i === 1 && <AnuncioArticulo />}
          </div>
        ))}
      </article>
      <div className="mt-8 rounded-xl border border-marca/30 bg-marca-claro/40 p-5">
        <p className="font-semibold">¿Listo para postular?</p>
        <Link href="/trabajos" className="mt-2 inline-block rounded-lg bg-marca px-4 py-2 text-sm font-semibold text-white">Ver convocatorias vigentes</Link>
      </div>
      <AnuncioTop />
      <section className="mt-8">
        <h2 className="mb-2 text-lg font-bold">Otras guías</h2>
        <ul className="space-y-1">
          {otras.map((o) => (
            <li key={o.slug}><Link href={`/guias/${o.slug}`} className="text-marca hover:underline">{o.titulo}</Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
