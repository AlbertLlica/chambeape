import { FormConvocatoria } from "@/components/FormConvocatoria";
import { getRegiones } from "@/lib/consultas";

export default async function Nueva() {
  const regiones = await getRegiones();
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Nueva convocatoria</h1>
      <FormConvocatoria regiones={regiones} v={{ estado: "publicada", modalidad: "presencial" }} />
    </>
  );
}
