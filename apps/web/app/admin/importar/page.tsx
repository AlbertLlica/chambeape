import { FormImportar } from "@/components/FormImportar";

export default function Importar() {
  return (
    <>
      <h1 className="mb-1 text-2xl font-bold">Importar convocatorias (JSON)</h1>
      <p className="mb-4 text-sm text-suave">
        Pega un arreglo con el formato de <code>ConvocatoriaEntrada</code>. Reimportar la misma convocatoria (misma URL + título +
        institución) la actualiza, no la duplica.
      </p>
      <FormImportar />
    </>
  );
}
