import { registrarClic } from "@/lib/consultas";

/** Cuenta el clic de salida y redirige a la publicación oficial. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const crudo = (await params).id;
  const id = /^\d{1,10}$/.test(crudo) ? Number(crudo) : NaN;
  const url = Number.isInteger(id) && id > 0 ? await registrarClic(id) : null;
  // Solo se redirige a http(s): nunca a "javascript:", "data:" u otros esquemas.
  if (!url || !/^https?:\/\//i.test(url)) return new Response("Convocatoria no encontrada", { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { Location: url, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
