import { getDb, hoyLima, slugRegion } from "@chambea/core";
import { buscarSimilar, importarLote, agregarFuente, type ConvocatoriaEntrada } from "@chambea/core/ingesta";
import { convocatorias } from "@chambea/core/schema";
import { and, eq, lt, or, isNull, sql } from "drizzle-orm";
import { espera, formatoOracion, textoPlano } from "./texto-html";

/**
 * Get on Board (getonbrd.com): portal de empleo tecnológico de Latinoamérica con API PÚBLICA
 * documentada, que según su centro de ayuda permite "mostrar empleos publicados en otro sitio".
 * Su robots.txt declara Content-Signal "search=yes, ai-train=no": se indexan para búsqueda y
 * nunca se usan para entrenar modelos.
 *
 *   GET https://www.getonbrd.com/api/v0/categories                    → categorías
 *   GET https://www.getonbrd.com/api/v0/categories/{id}/jobs?per_page=100&page=N&expand=[...]
 *
 * Se guardan solo las ofertas con país "Peru". El rango salarial NO se pasa al campo `sueldo`
 * (en soles) porque la API no indica la moneda: se muestra como texto citando la fuente.
 */

const API = "https://www.getonbrd.com/api/v0";
const PAUSA = Number(process.env.GETONBRD_PAUSA_MS ?? 1200);
const UA = `ChambeaPE-bot/1.0 (+${process.env.SITE_URL ?? "https://chambea.pe"}/contacto)`;

type Rel<T> = { data: T };
type Trabajo = {
  id: string;
  links?: { public_url?: string };
  attributes: {
    title: string;
    description?: string;
    functions?: string;
    desirable?: string;
    countries: string[];
    remote_modality?: string;
    min_salary?: number | null;
    max_salary?: number | null;
    published_at: number;
    category_name?: string;
    company: Rel<{ attributes?: { name?: string; web?: string } }>;
    location_cities?: Rel<{ attributes?: { name?: string; country?: string } }[]>;
    seniority?: Rel<{ attributes?: { name?: string } }>;
  };
};

async function pedir<T>(ruta: string): Promise<T> {
  await espera(PAUSA);
  const res = await fetch(`${API}${ruta}`, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
  if (res.status === 429 || res.status === 403) throw new Error(`Get on Board respondió HTTP ${res.status}: se detiene`);
  if (!res.ok) throw new Error(`Get on Board ${ruta} → HTTP ${res.status}`);
  return (await res.json()) as T;
}

const MODALIDAD: Record<string, ConvocatoriaEntrada["modalidad"]> = {
  fully_remote: "remoto",
  remote_local: "remoto",
  temporarily_remote: "remoto",
  hybrid: "hibrido",
  no_remote: "presencial",
};

/** Viñetas de un bloque HTML (requisitos, deseables) como líneas de texto. */
function vinetas(html: string | undefined): string[] {
  if (!html) return [];
  const items = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => textoPlano(m[1]));
  const lineas = items.length ? items : textoPlano(html).split(/\n+|(?<=\.)\s+/);
  return lineas.map((l) => l.trim()).filter((l) => l.length > 3 && l.length < 300).slice(0, 15);
}

function aEntrada(t: Trabajo): ConvocatoriaEntrada | null {
  const a = t.attributes;
  const empresa = a.company?.data?.attributes?.name?.trim();
  if (!empresa) return null;
  const ciudad = a.location_cities?.data?.find((c) => c.attributes?.country === "Peru")?.attributes?.name ?? null;
  const modalidad = MODALIDAD[a.remote_modality ?? ""] ?? "presencial";
  const region = ciudad && slugRegion(ciudad) !== "nacional" ? ciudad : modalidad === "remoto" ? "Nacional" : "Lima";
  const publicada = new Date(a.published_at * 1000);
  const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(publicada);
  const url = t.links?.public_url ?? `https://www.getonbrd.com/jobs/${t.id}`;
  const rango =
    a.min_salary || a.max_salary
      ? ` Rango salarial publicado en Get on Board: ${[a.min_salary, a.max_salary].filter(Boolean).map((x) => x!.toLocaleString("es-PE")).join(" – ")} (revisa la moneda en la oferta original).`
      : "";
  const nivel = a.seniority?.data?.attributes?.name;
  return {
    idExterno: `getonbrd:${t.id}`,
    fuente: "getonbrd",
    titulo: a.title.slice(0, 200),
    institucion: empresa,
    institucionTipo: "privada",
    regimen: "privado",
    region,
    ubicacion: ciudad,
    modalidad,
    fechaPublicacion: fecha,
    fechaCierre: null,
    fuenteUrl: url,
    resumen: `${empresa} busca ${a.title}${nivel ? ` (${nivel})` : ""}${ciudad ? ` en ${ciudad}` : modalidad === "remoto" ? " (remoto)" : ""}. Oferta publicada en Get on Board${a.category_name ? `, categoría ${a.category_name}` : ""}.${rango}`,
    requisitos: [...vinetas(a.description), ...vinetas(a.desirable).map((d) => `Deseable: ${formatoOracion(d)}`)],
    funciones: vinetas(a.functions),
    documentos: [{ titulo: "Oferta en Get on Board", url }],
  };
}

type RespuestaLista = { data: Trabajo[]; meta?: { total_pages?: number } };

/** Recorre todas las categorías y guarda las ofertas de Perú. Cierra las que ya no aparecen. */
export async function sincronizarGetonbrd() {
  const r = { vistas: 0, nuevas: 0, actualizadas: 0, enlazadas: 0, cerradas: 0, errores: 0, slugs: [] as string[], detenido: null as string | null };
  const inicio = new Date();
  try {
    const cats = await pedir<{ data: { id: string }[] }>("/categories?per_page=100");
    for (const c of cats.data) {
      for (let pagina = 1; pagina <= 20; pagina++) {
        const lista = await pedir<RespuestaLista>(
          `/categories/${c.id}/jobs?per_page=100&page=${pagina}&expand=${encodeURIComponent('["company","location_cities","seniority"]')}`,
        );
        const peru = lista.data.filter((t) => t.attributes.countries?.some((p) => /^per[uú]$/i.test(p)));
        const entradas: ConvocatoriaEntrada[] = [];
        for (const t of peru) {
          const e = aEntrada(t);
          if (!e) continue;
          r.vistas++;
          // ¿La misma oferta ya entró desde otro portal (misma empresa, región y título casi igual)?
          const otra = await buscarSimilar(e.institucion, slugRegion(e.region), e.titulo);
          if (otra && !otra.fuenteUrl.includes("getonbrd.com")) {
            await agregarFuente(otra.id, { fuenteUrl: otra.fuenteUrl, documentos: e.documentos ?? [] });
            r.enlazadas++;
            continue;
          }
          entradas.push(e);
        }
        const g = await importarLote(entradas, { fusionar: true });
        r.nuevas += g.creadas;
        r.actualizadas += g.actualizadas;
        r.errores += g.errores.length;
        r.slugs.push(...g.slugs);
        for (const e of g.errores.slice(0, 3)) console.warn(`[getonbrd] ${e.error}`);
        if (pagina >= (lista.meta?.total_pages ?? 1)) break;
      }
    }
    // Las ofertas de Get on Board no traen fecha de cierre: se cierran cuando la API deja de mostrarlas.
    const cerradas = await getDb()
      .update(convocatorias)
      .set({ estado: "vencida", actualizadoEn: new Date() })
      .where(
        and(
          eq(convocatorias.fuente, "getonbrd"),
          eq(convocatorias.estado, "publicada"),
          or(isNull(convocatorias.vistoEn), lt(convocatorias.vistoEn, inicio)),
          sql`${convocatorias.fechaPublicacion} <= ${hoyLima()}`,
        ),
      )
      .returning({ slug: convocatorias.slug });
    r.cerradas = cerradas.length;
    r.slugs.push(...cerradas.map((x) => x.slug));
  } catch (e) {
    r.detenido = (e as Error).message;
    console.error(`[getonbrd] detenido: ${r.detenido}`);
  }
  return r;
}
