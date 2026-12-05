import Link from "next/link";
import { Migas } from "@/components/Seo";
import { GUIAS } from "@/contenido/guias";

export const metadata = {
  title: "Guías para postular a convocatorias y conseguir trabajo",
  description: "Guías prácticas para postular a convocatorias CAS, armar tu CV documentado, prácticas en el Estado y evitar estafas laborales.",
  alternates: { canonical: "/guias" },
};

export default function Guias() {
  return (
    <div className="contenedor max-w-3xl py-6">
      <Migas items={[{ nombre: "Guías", href: "/guias" }]} />
      <h1 className="text-3xl font-bold">Guías para postular</h1>
      <p className="mt-2 text-suave">Todo lo que necesitas para preparar tu postulación y no quedar fuera por detalles.</p>
      <ul className="mt-6 space-y-3">
        {GUIAS.map((g) => (
          <li key={g.slug} className="rounded-xl border border-borde bg-white p-4 hover:border-marca">
            <Link href={`/guias/${g.slug}`} className="text-lg font-semibold hover:text-marca">{g.titulo}</Link>
            <p className="mt-1 text-sm text-suave">{g.descripcion}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
