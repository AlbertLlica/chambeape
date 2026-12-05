import { getDb } from "@chambea/core";
import { cambios, convocatorias, documentosArchivados, ejecuciones } from "@chambea/core/schema";
import { count, desc, sql } from "drizzle-orm";

/** Estado de cada fuente: volumen, última ejecución, errores y detenciones (bloqueos o cambios de formato). */
export default async function Fuentes() {
  const db = getDb();
  const [porFuente, ultimas, [docs], [cambiosSemana]] = await Promise.all([
    db
      .select({
        fuente: convocatorias.fuente,
        vigentes: sql<number>`count(*) filter (where ${convocatorias.estado} = 'publicada')::int`,
        total: count(),
        ultima: sql<string>`max(${convocatorias.actualizadoEn})::text`,
      })
      .from(convocatorias)
      .groupBy(convocatorias.fuente),
    db.select().from(ejecuciones).orderBy(desc(ejecuciones.id)).limit(40),
    db
      .select({ n: count(), escaneados: sql<number>`count(*) filter (where ${documentosArchivados.escaneado})::int`, mb: sql<number>`round(sum(${documentosArchivados.bytes}) / 1048576.0)::int` })
      .from(documentosArchivados),
    db.select({ n: count() }).from(cambios).where(sql`${cambios.detectadoEn} > now() - interval '7 days'`),
  ]);
  const fila = "border-b border-borde px-2 py-1.5 text-left";
  return (
    <div className="space-y-8">
      <section>
        <h1 className="mb-2 text-xl font-bold">Fuentes</h1>
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={fila}>Fuente</th>
              <th className={fila}>Vigentes</th>
              <th className={fila}>Total</th>
              <th className={fila}>Última actualización</th>
            </tr>
          </thead>
          <tbody>
            {porFuente.map((f) => (
              <tr key={f.fuente}>
                <td className={fila}>{f.fuente}</td>
                <td className={`${fila} tabular-nums`}>{f.vigentes}</td>
                <td className={`${fila} tabular-nums`}>{f.total}</td>
                <td className={fila}>{f.ultima?.slice(0, 16)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-sm text-suave">
          Documentos archivados: {docs.n} ({docs.mb ?? 0} MB, {docs.escaneados} escaneados pendientes de OCR) · Cambios detectados en 7 días: {cambiosSemana.n}
        </p>
      </section>
      <section>
        <h2 className="mb-2 text-lg font-bold">Últimas ejecuciones</h2>
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className={fila}>Tarea</th>
              <th className={fila}>Inicio</th>
              <th className={fila}>Duración</th>
              <th className={fila}>Estado</th>
              <th className={fila}>Resumen / error</th>
            </tr>
          </thead>
          <tbody>
            {ultimas.map((e) => (
              <tr key={e.id} className={e.estado === "error" || e.estado === "detenido" ? "bg-red-50" : undefined}>
                <td className={fila}>{e.tarea}</td>
                <td className={fila}>{e.inicio.toISOString().slice(0, 16).replace("T", " ")}</td>
                <td className={`${fila} tabular-nums`}>{e.fin ? `${Math.round((e.fin.getTime() - e.inicio.getTime()) / 1000)} s` : "…"}</td>
                <td className={fila}>{e.estado}</td>
                <td className={`${fila} max-w-md truncate font-mono text-xs`} title={e.error ?? JSON.stringify(e.resumen)}>
                  {e.error ?? JSON.stringify(e.resumen)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export const dynamic = "force-dynamic";
