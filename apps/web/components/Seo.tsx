import Link from "next/link";
import { sitio } from "@/lib/site";

export function JsonLd({ datos }: { datos: object }) {
  return (
    <script
      type="application/ld+json"
      // "<" escapado para que el JSON no pueda cerrar la etiqueta <script>
      dangerouslySetInnerHTML={{ __html: JSON.stringify(datos).replace(/</g, "\\u003c") }}
    />
  );
}

export type Miga = { nombre: string; href: string };

export function Migas({ items }: { items: Miga[] }) {
  const todas = [{ nombre: "Inicio", href: "/" }, ...items];
  return (
    <>
      <nav aria-label="Ruta" className="mb-3 text-xs text-suave">
        <ol className="flex min-w-0 items-center gap-1">
          {todas.map((m, i) => (
            <li key={m.href} className={`flex gap-1 ${i === todas.length - 1 ? "min-w-0" : "shrink-0"}`}>
              {i > 0 && <span aria-hidden>›</span>}
              {/* El último tramo (p. ej. un título largo) se corta con "…" en una sola línea */}
              {i === todas.length - 1 ? <span className="truncate" title={m.nombre}>{m.nombre}</span> : <Link href={m.href} className="hover:text-marca">{m.nombre}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        datos={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: todas.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: m.nombre, item: `${sitio.url}${m.href}` })),
        }}
      />
    </>
  );
}
