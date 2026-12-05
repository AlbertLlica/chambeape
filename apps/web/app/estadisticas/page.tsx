import type { Metadata } from "next";
import Link from "next/link";
import { analitica } from "@/lib/analitica";
import { enBuild } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Estadísticas del empleo en convocatorias del Perú",
  description: "Demanda por carrera y región, sueldos medianos por profesión, entidades que más convocan y tendencia semanal de convocatorias.",
  alternates: { canonical: "/estadisticas" },
};

const soles = (n: number) => `S/ ${n.toLocaleString("es-PE")}`;

export default async function Estadisticas() {
  if (enBuild()) return null;
  const a = await analitica();
  const t = a.totales;
  return (
    <div className="contenedor py-8">
      <h1 className="text-2xl font-bold">Estadísticas del mercado laboral</h1>
      <p className="mt-1 max-w-3xl text-sm text-suave">
        Calculadas sobre las convocatorias que recopilamos de fuentes oficiales y portales autorizados ({a.porFuente.map((f) => `${f.fuente}: ${f.n.toLocaleString("es-PE")}`).join(" · ")}).
        No representan todo el mercado laboral peruano. Se actualizan cada hora.
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-4">
        <Cifra titulo="Convocatorias vigentes" valor={t.vigentes.toLocaleString("es-PE")} />
        <Cifra titulo="Sector público / privado" valor={`${t.publicas.toLocaleString("es-PE")} / ${t.privadas.toLocaleString("es-PE")}`} />
        <Cifra titulo="Publican su sueldo" valor={t.vigentes ? `${Math.round((t.conSueldo / t.vigentes) * 100)} %` : "—"} />
        <Cifra titulo="Sueldo mediano publicado" valor={t.medianaSueldo ? soles(t.medianaSueldo) : "—"} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel titulo="Demanda por carrera" nota="Convocatorias vigentes que piden cada carrera (una convocatoria puede pedir varias).">
          <Barras filas={a.porCarrera.map((x) => ({ etiqueta: x.nombre, valor: x.n, href: `/trabajos?carrera=${x.slug}` }))} />
        </Panel>
        <Panel titulo="Regiones con más convocatorias" nota="Convocatorias vigentes por departamento.">
          <Barras filas={a.porRegion.slice(0, 15).map((x) => ({ etiqueta: x.nombre, valor: x.n, href: `/trabajos/${x.slug}` }))} />
        </Panel>
        <Panel titulo="Sueldo mediano por carrera" nota="Mediana mensual publicada en los últimos 90 días (mín. 5 convocatorias). Pasa el cursor para ver el rango intercuartil.">
          <Barras
            filas={a.sueldos.map((x) => ({ etiqueta: x.nombre, valor: x.mediana, detalle: `${x.n} convocatorias · 50 % entre ${soles(x.p25)} y ${soles(x.p75)}` }))}
            formato={soles}
          />
        </Panel>
        <Panel titulo="Nuevas convocatorias por semana" nota="Últimas 12 semanas, por fecha de publicación.">
          <Linea puntos={a.semanas.map((s) => ({ etiqueta: s.semana, valor: s.n }))} />
        </Panel>
        <Panel titulo="Entidades públicas que más convocan" nota="Últimos 90 días.">
          <Barras filas={a.porEntidad.map((x) => ({ etiqueta: x.nombre, valor: x.n, href: `/institucion/${x.slug}` }))} />
        </Panel>
        <Panel titulo="Empresas que más contratan" nota="Últimos 90 días, ofertas privadas de fuentes autorizadas.">
          {a.porEmpresa.length ? (
            <Barras filas={a.porEmpresa.map((x) => ({ etiqueta: x.nombre, valor: x.n, href: `/institucion/${x.slug}` }))} />
          ) : (
            <p className="text-sm text-suave">Aún no hay suficientes ofertas privadas.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Cifra({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="rounded-xl border border-borde bg-white p-4">
      <p className="text-xs text-suave">{titulo}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{valor}</p>
    </div>
  );
}

function Panel({ titulo, nota, children }: { titulo: string; nota: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-borde bg-white p-5">
      <h2 className="font-bold">{titulo}</h2>
      <p className="mb-4 text-xs text-suave">{nota}</p>
      {children}
    </section>
  );
}

type Fila = { etiqueta: string; valor: number; href?: string; detalle?: string };

/** Barras horizontales de una sola serie: un tono, extremo redondeado, valor al final, tooltip nativo. */
function Barras({ filas, formato = (n: number) => n.toLocaleString("es-PE") }: { filas: Fila[]; formato?: (n: number) => string }) {
  const max = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <ul className="space-y-1.5" role="list">
      {filas.map((f) => {
        const titulo = `${f.etiqueta}: ${formato(f.valor)}${f.detalle ? ` (${f.detalle})` : ""}`;
        const etiqueta = f.href ? (
          <Link href={f.href} className="hover:text-marca hover:underline">{f.etiqueta}</Link>
        ) : (
          f.etiqueta
        );
        return (
          <li key={f.etiqueta} className="group grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 text-sm" title={titulo}>
            <span className="truncate text-tinta">{etiqueta}</span>
            <span className="flex items-center gap-2">
              <span className="h-3 rounded-r bg-marca transition-opacity group-hover:opacity-80" style={{ width: `${Math.max(2, (f.valor / max) * 85)}%` }} aria-hidden />
              <span className="shrink-0 tabular-nums text-suave">{formato(f.valor)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Línea de una sola serie en SVG, con marcadores y tooltip nativo por punto. */
function Linea({ puntos }: { puntos: { etiqueta: string; valor: number }[] }) {
  if (puntos.length < 2) return <p className="text-sm text-suave">Aún no hay suficientes semanas de datos.</p>;
  const W = 520;
  const H = 180;
  const m = { izq: 36, der: 12, arr: 12, aba: 24 };
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const x = (i: number) => m.izq + (i / (puntos.length - 1)) * (W - m.izq - m.der);
  const y = (v: number) => H - m.aba - (v / max) * (H - m.arr - m.aba);
  const d = puntos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(" ");
  const fecha = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Nuevas convocatorias por semana">
      {[0, 0.5, 1].map((k) => (
        <g key={k}>
          <line x1={m.izq} x2={W - m.der} y1={y(max * k)} y2={y(max * k)} stroke="#e2e8f0" strokeWidth={1} />
          <text x={m.izq - 6} y={y(max * k) + 4} textAnchor="end" fontSize={10} fill="#64748b">
            {Math.round(max * k).toLocaleString("es-PE")}
          </text>
        </g>
      ))}
      <path d={d} fill="none" stroke="#0f766e" strokeWidth={2} strokeLinejoin="round" />
      {puntos.map((p, i) => (
        <g key={p.etiqueta}>
          <title>{`Semana del ${fecha(p.etiqueta)}: ${p.valor.toLocaleString("es-PE")} convocatorias`}</title>
          <circle cx={x(i)} cy={y(p.valor)} r={12} fill="transparent" />
          <circle cx={x(i)} cy={y(p.valor)} r={4} fill="#0f766e" stroke="#fff" strokeWidth={2} />
          {(i === 0 || i === puntos.length - 1 || i % 3 === 0) && (
            <text x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} fill="#64748b">
              {fecha(p.etiqueta)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
