export const dynamic = "force-dynamic";

import { totalVigentes } from "@/lib/consultas";
import { POR_SITEMAP, sitio } from "@/lib/site";



/** Índice de sitemaps: uno de páginas fijas/landings y N de fichas (10k URLs c/u). */
export async function GET() {
  const n = Math.max(1, Math.ceil((await totalVigentes()) / POR_SITEMAP));
  const archivos = ["paginas", ...Array.from({ length: n }, (_, i) => `convocatorias-${i + 1}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${archivos.map((a) => `  <sitemap><loc>${sitio.url}/sitemaps/${a}.xml</loc></sitemap>`).join("\n")}
</sitemapindex>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "public, s-maxage=3600" } });
}
