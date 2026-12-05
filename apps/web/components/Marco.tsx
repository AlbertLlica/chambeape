import { REGIONES } from "@chambea/core";
import { Bookmark, UserRound } from "lucide-react";
import Link from "next/link";
import { botonVariantes } from "@/components/ui/button";
import { anioActual, sitio } from "@/lib/site";

export function Cabecera() {
  return (
    <header className="sticky top-0 z-30 border-b border-borde bg-white/95 backdrop-blur">
      <div className="contenedor flex h-14 items-center justify-between gap-4">
        <Link href="/" className="text-lg font-extrabold tracking-tight text-marca">
          Chambea<span className="text-acento">PE</span>
        </Link>
        <nav className="flex items-center gap-3 text-sm font-medium whitespace-nowrap sm:gap-4">
          <Link href="/trabajos" className="hover:text-marca">Trabajos</Link>
          <Link href="/trabajos?regimen=practicas" className="hover:text-marca">Prácticas</Link>
          {/* En el celular solo lo esencial: el resto está en el pie de página */}
          <Link href="/estadisticas" className="hidden hover:text-marca md:inline">Estadísticas</Link>
          <Link href="/guias" className="hidden hover:text-marca md:inline">Guías</Link>
          <Link href="/mis-oportunidades" className="inline-flex items-center gap-1.5 hover:text-marca" aria-label="Mis oportunidades">
            <Bookmark className="size-4 md:hidden" aria-hidden />
            <span className="hidden md:inline">Mis oportunidades</span>
          </Link>
          <Link href="/perfil" className={botonVariantes({ tamano: "sm", className: "px-2.5 sm:px-3" })} aria-label="Mi perfil">
            <UserRound aria-hidden />
            <span className="hidden sm:inline">Mi perfil</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Pie() {
  const anio = anioActual();
  return (
    <footer className="mt-16 border-t border-borde bg-white">
      <div className="contenedor grid gap-8 py-10 text-sm md:grid-cols-4">
        <div>
          <p className="text-lg font-extrabold text-marca">
            Chambea<span className="text-acento">PE</span>
          </p>
          <p className="mt-2 text-suave">{sitio.lema}. Información recopilada de fuentes oficiales; postula siempre por el canal de la entidad.</p>
        </div>
        <div className="md:col-span-2">
          <p className="mb-2 font-semibold">Trabajos por región {anio}</p>
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {REGIONES.map((r) => (
              <li key={r.slug}>
                <Link href={`/trabajos/${r.slug}`} className="text-suave hover:text-marca">
                  Trabajos en {r.nombre}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-2 font-semibold">{sitio.nombre}</p>
          <ul className="space-y-1 text-suave">
            <li><Link href="/nosotros" className="hover:text-marca">Sobre nosotros</Link></li>
            <li><Link href="/guias" className="hover:text-marca">Guías para postular</Link></li>
            <li><Link href="/estadisticas" className="hover:text-marca">Estadísticas</Link></li>
            <li><Link href="/contacto" className="hover:text-marca">Contacto</Link></li>
            <li><Link href="/publicar" className="hover:text-marca">Publica tu oferta</Link></li>
            <li><Link href="/privacidad" className="hover:text-marca">Política de privacidad</Link></li>
            <li><Link href="/terminos" className="hover:text-marca">Términos y condiciones</Link></li>
          </ul>
        </div>
      </div>
      <p className="border-t border-borde py-4 text-center text-xs text-suave">
        © {anio} {sitio.nombre}. No somos una entidad del Estado ni intermediamos en los procesos de selección.
      </p>
    </footer>
  );
}
