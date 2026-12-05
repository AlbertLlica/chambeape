import { FormAlerta } from "@/components/FormAlerta";
import { Migas } from "@/components/Seo";
import { getCarreras, getRegiones } from "@/lib/consultas";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Alertas de empleo gratis por correo",
  description: "Recibe en tu correo las nuevas convocatorias de tu región y carrera. Gratis y con baja en un clic.",
  alternates: { canonical: "/alertas" },
};

export default async function Alertas() {
  const [regiones, carreras] = await Promise.all([getRegiones(), getCarreras()]);
  return (
    <div className="contenedor max-w-2xl py-8">
      <Migas items={[{ nombre: "Alertas", href: "/alertas" }]} />
      <h1 className="text-3xl font-bold">Alertas de empleo gratis</h1>
      <p className="mt-2 mb-6 text-suave">
        Elige tu región y tu carrera. Cada mañana te enviamos solo las convocatorias nuevas que encajan contigo. Así no se te pasa ninguna fecha de cierre.
      </p>
      <FormAlerta regiones={regiones} carreras={carreras} />
    </div>
  );
}
