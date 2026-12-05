import { revalidatePath } from "next/cache";

/** Refresca portada, landings e instituciones; y las fichas indicadas. */
export function revalidarTodo(slugs: string[] = []) {
  revalidatePath("/");
  revalidatePath("/trabajos/[region]/[[...resto]]", "page");
  revalidatePath("/institucion/[slug]", "page");
  // Muchas fichas: más barato invalidar la ruta completa que una por una.
  if (slugs.length > 200) revalidatePath("/convocatoria/[slug]", "page");
  else for (const s of slugs) revalidatePath(`/convocatoria/${s}`);
}
