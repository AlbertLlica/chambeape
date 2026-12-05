import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormAcceso } from "@/components/FormAcceso";
import { rutaInterna } from "@/lib/seguridad";
import { usuarioActual } from "@/lib/sesion";

export const metadata: Metadata = { title: "Entrar a tu cuenta", robots: { index: false } };

type SP = Promise<{ volver?: string; error?: string }>;

export default async function Cuenta({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  if (await usuarioActual()) redirect(rutaInterna(sp.volver));
  return (
    <div className="contenedor max-w-md py-10">
      <h1 className="text-2xl font-bold">Entra a tu cuenta</h1>
      <p className="mb-5 mt-1 text-sm text-suave">
        Crea tu perfil profesional, sube tu CV y descubre qué convocatorias son compatibles contigo. Es gratis.
      </p>
      {sp.error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">El enlace venció o ya se usó. Pide uno nuevo.</p>}
      <FormAcceso volver={rutaInterna(sp.volver)} />
    </div>
  );
}
