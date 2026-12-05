/** /ads.txt generado desde variables de entorno (AdSense + partners extra). */
export async function GET() {
  const cliente = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.replace(/^ca-/, "");
  const lineas = [
    cliente && `google.com, ${cliente}, DIRECT, f08c47fec0942fa0`,
    ...(process.env.ADS_TXT_EXTRA ?? "").split("|").map((l) => l.trim()),
  ].filter(Boolean);
  return new Response(lineas.join("\n") + "\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=86400" },
  });
}
