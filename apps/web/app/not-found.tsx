import Link from "next/link";

export default function NoEncontrado() {
  return (
    <div className="contenedor max-w-xl py-20 text-center">
      <h1 className="text-3xl font-bold">Página no encontrada</h1>
      <p className="mt-2 text-suave">Puede que la convocatoria haya sido retirada o que el enlace esté mal escrito.</p>
      <Link href="/trabajos" className="mt-6 inline-block rounded-lg bg-marca px-4 py-2 font-semibold text-white">Buscar convocatorias</Link>
    </div>
  );
}
