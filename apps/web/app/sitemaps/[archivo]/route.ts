import { REGIONES } from "@chambea/core";
import { carrerasEnRegion, institucionesActivas, slugsVigentes } from "@/lib/consultas";
import { POR_SITEMAP, sitio } from "@/lib/site";
import { GUIAS } from "@/contenido/guias";

type Url = { loc: string; lastmod?: string };

const xml = (urls: Url[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${sitio.url}${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`).join("\n")}
</urlset>`;

export async function GET(_req: Request, { params }: { params: Promise<{ archivo: string }> }) {
  const archivo = (await params).archivo.replace(/\.xml$/, "");
  let urls: Url[];

  if (archivo === "paginas") {
    const fijas = ["/", "/trabajos", "/guias", "/alertas", "/nosotros", "/contacto", "/publicar"].map((loc) => ({ loc }));
    const guias = GUIAS.map((g) => ({ loc: `/guias/${g.slug}`, lastmod: g.actualizado }));
    const regiones = [...REGIONES.map((r) => r.slug), "nacional"];
    const landings: Url[] = [];
    for (const r of regiones) {
      landings.push({ loc: `/trabajos/${r}` });
      // Solo combinaciones región × carrera con ofertas: no publicar páginas vacías.
      for (const c of await carrerasEnRegion(r)) landings.push({ loc: `/trabajos/${r}/${c.slug}` });
    }
    const inst = (await institucionesActivas()).map((i) => ({ loc: `/institucion/${i.slug}` }));
    urls = [...fijas, ...guias, ...landings, ...inst];
  } else {
    const m = archivo.match(/^convocatorias-(\d+)$/);
    if (!m) return new Response("No encontrado", { status: 404 });
    const filas = await slugsVigentes((Number(m[1]) - 1) * POR_SITEMAP, POR_SITEMAP);
    urls = filas.map((f) => ({ loc: `/convocatoria/${f.slug}`, lastmod: new Date(f.actualizadoEn).toISOString() }));
  }
  return new Response(xml(urls), { headers: { "Content-Type": "application/xml", "Cache-Control": "public, s-maxage=3600" } });
}
