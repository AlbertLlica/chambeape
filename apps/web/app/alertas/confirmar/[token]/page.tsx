import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { botonVariantes } from "@/components/ui/button";
import { confirmar } from "@/lib/alertas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirmar alerta", robots: { index: false } };

export default async function Confirmar({ params }: { params: Promise<{ token: string }> }) {
  const s = await confirmar((await params).token);
  return (
    <div className="contenedor max-w-xl py-16 text-center">
      {s ? (
        <>
          <CheckCircle2 className="mx-auto mb-3 size-12 text-emerald-600" aria-hidden />
          <h1 className="text-2xl font-bold">¡Alerta activada!</h1>
          <p className="mt-2 text-suave">Te enviaremos las nuevas convocatorias a {s.email}.</p>
        </>
      ) : (
        <h1 className="text-2xl font-bold">Este enlace ya no es válido</h1>
      )}
      <Link href="/trabajos" className={botonVariantes({ className: "mt-6" })}>Ver convocatorias</Link>
    </div>
  );
}
