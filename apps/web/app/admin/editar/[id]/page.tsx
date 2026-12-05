import Link from "next/link";
import { notFound } from "next/navigation";
import { FormConvocatoria } from "@/components/FormConvocatoria";
import { paraEditar } from "@/lib/admin";
import { getRegiones } from "@/lib/consultas";

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [d, regiones] = await Promise.all([paraEditar(id), getRegiones()]);
  if (!d) notFound();
  const c = d.conv;
  return (
    <>
      <h1 className="mb-1 text-2xl font-bold">Editar #{c.id}</h1>
      <Link href={`/convocatoria/${c.slug}`} className="mb-4 inline-block text-sm text-marca">
        Ver ficha pública ↗
      </Link>
      <FormConvocatoria
        regiones={regiones}
        v={{
          id: c.id,
          titulo: c.titulo,
          fuenteUrl: c.fuenteUrl,
          institucion: d.institucion,
          siglas: d.siglas,
          region: d.region,
          ubicacion: c.ubicacion,
          regimen: c.regimen,
          nivel: c.nivel,
          modalidad: c.modalidad,
          codigoProceso: c.codigoProceso,
          sueldo: c.sueldo,
          vacantes: c.vacantes,
          fechaPublicacion: c.fechaPublicacion,
          fechaCierre: c.fechaCierre,
          estado: c.estado,
          destacadoHasta: c.destacadoHasta ? new Date(c.destacadoHasta).toISOString().slice(0, 10) : null,
          resumen: c.resumen,
          requisitos: c.requisitos.join("\n"),
          funciones: c.funciones.join("\n"),
          documentos: c.documentos.map((x) => `${x.titulo} | ${x.url}`).join("\n"),
          etapas: c.etapas.map((x) => `${x.nombre} | ${x.fecha ?? ""}`).join("\n"),
          carreras: d.carreras.join(", "),
        }}
      />
    </>
  );
}
