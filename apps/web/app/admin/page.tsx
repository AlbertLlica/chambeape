import Link from "next/link";
import { listarAdmin } from "@/lib/admin";
import { fechaCorta } from "@/lib/formato";

type SP = Promise<{ q?: string; pagina?: string; ok?: string }>;

export default async function AdminInicio({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const filas = await listarAdmin(sp.q, pagina);
  return (
    <>
      {sp.ok && (
        <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Guardado. <Link href={`/convocatoria/${sp.ok}`} className="underline">Ver ficha</Link>
        </p>
      )}
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Buscar…" className="w-full rounded-lg border border-borde px-3 py-2" />
        <button className="rounded-lg bg-marca px-4 text-white">Buscar</button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-borde bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-suave">
            <tr><th className="p-2">ID</th><th className="p-2">Título</th><th className="p-2">Institución</th><th className="p-2">Región</th><th className="p-2">Cierre</th><th className="p-2">Estado</th><th className="p-2">Clics</th></tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id} className="border-t border-borde">
                <td className="p-2 text-suave">{f.id}</td>
                <td className="p-2"><Link href={`/admin/editar/${f.id}`} className="font-medium text-marca">{f.titulo}</Link>{f.destacada && <span className="ml-1 rounded bg-acento px-1.5 text-xs text-white">Destacada</span>}</td>
                <td className="p-2">{f.institucion}</td>
                <td className="p-2">{f.region}</td>
                <td className="p-2">{fechaCorta(f.fechaCierre)}</td>
                <td className="p-2">{f.estado}</td>
                <td className="p-2">{f.clics}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex gap-3 text-sm">
        {pagina > 1 && <Link href={`/admin?pagina=${pagina - 1}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}>← Anterior</Link>}
        {filas.length === 50 && <Link href={`/admin?pagina=${pagina + 1}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}>Siguiente →</Link>}
      </div>
    </>
  );
}
