import { revalidarTodo } from "@/lib/revalidar";
import { igualesSeguro, secretoFuerte } from "@/lib/seguridad";

/** El worker llama aquí tras cambios en la BD. Body: { slugs?: string[] } */
export async function POST(req: Request) {
  const token = process.env.REVALIDATE_TOKEN;
  // En producción un token débil o el de ejemplo desactiva el endpoint.
  if (!secretoFuerte(token, 24) || !igualesSeguro(req.headers.get("authorization") ?? "", `Bearer ${token}`)) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const { slugs = [] } = (await req.json().catch(() => ({}))) as { slugs?: unknown };
  const validos = Array.isArray(slugs) ? slugs.filter((s): s is string => typeof s === "string" && s.length <= 200).slice(0, 20_000) : [];
  revalidarTodo(validos);
  return Response.json({ ok: true, fichas: validos.length });
}
