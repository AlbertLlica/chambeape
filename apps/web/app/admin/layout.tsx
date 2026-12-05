import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="contenedor py-6">
      <nav className="mb-6 flex gap-4 border-b border-borde pb-3 text-sm font-medium">
        <Link href="/admin">Convocatorias</Link>
        <Link href="/admin/nueva">+ Nueva</Link>
        <Link href="/admin/importar">Importar JSON</Link>
        <Link href="/admin/fuentes">Fuentes y ejecuciones</Link>
      </nav>
      {children}
    </div>
  );
}
