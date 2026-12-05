import { redirect } from "next/navigation";
import { buscarPorToken, darDeBaja } from "@/lib/alertas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Darse de baja", robots: { index: false } };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ hecho?: string }> };

/** Pide un clic de confirmación: los antivirus de correo abren los enlaces y darían de baja sin querer. */
export default async function Baja({ params, searchParams }: Props) {
  const { token } = await params;
  if ((await searchParams).hecho) {
    return <p className="contenedor max-w-xl py-16 text-center text-xl font-semibold">Listo, ya no recibirás esta alerta.</p>;
  }
  const s = await buscarPorToken(token);
  async function confirmarBaja() {
    "use server";
    await darDeBaja(token);
    redirect(`/alertas/baja/${token}?hecho=1`);
  }
  return (
    <div className="contenedor max-w-xl py-16 text-center">
      {s ? (
        <form action={confirmarBaja}>
          <h1 className="text-2xl font-bold">¿Dejar de recibir esta alerta?</h1>
          <p className="mt-2 text-suave">{s.email}</p>
          <button className="mt-6 rounded-lg bg-red-600 px-5 py-2 font-semibold text-white">Sí, darme de baja</button>
        </form>
      ) : (
        <h1 className="text-2xl font-bold">Esta alerta ya no existe</h1>
      )}
    </div>
  );
}
