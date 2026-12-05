import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { legales } from "@/contenido/legales";
import { Markdown } from "@/lib/markdown";

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(legales()).map((pagina) => ({ pagina }));

type Params = Promise<{ pagina: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { pagina } = await params;
  const p = legales()[pagina];
  return p ? { title: p.titulo, description: p.descripcion, alternates: { canonical: `/${pagina}` } } : {};
}

export default async function PaginaLegal({ params }: { params: Params }) {
  const p = legales()[(await params).pagina];
  if (!p) notFound();
  return (
    <article className="contenedor prosa max-w-3xl py-8">
      <h1 className="text-3xl font-bold">{p.titulo}</h1>
      <Markdown texto={p.cuerpo} />
    </article>
  );
}
