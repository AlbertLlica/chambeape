import { asc, eq, gt, inArray } from "drizzle-orm";
import { cerrarDb, getDb } from "../db";
import { carrerasEn, extraerRequisitos, seccionPerfil, type SegmentoFuente } from "../requisitos";
import { normalizar } from "../texto";
import { carreras, convocatoriaCarreras, convocatorias, distritos, documentosArchivados, provincias, regiones, requisitos } from "../schema";
import { ubicarEnRegion } from "../ubigeo";

/**
 * Reprocesa SIN conexión a internet las convocatorias ya guardadas: vuelve a extraer los
 * requisitos estructurados (de las líneas guardadas y de los PDF archivados) y la provincia/
 * distrito. Úsalo tras mejorar los extractores: pnpm --filter @chambea/core db:reprocesar
 */
const db = getDb();
const idCarrera = new Map((await db.select({ id: carreras.id, slug: carreras.slug }).from(carreras)).map((c) => [c.slug, c.id]));
const idProv = new Map((await db.select({ id: provincias.id, u: provincias.ubigeo }).from(provincias)).map((p) => [p.u, p.id]));
const idDist = new Map((await db.select({ id: distritos.id, u: distritos.ubigeo }).from(distritos)).map((d) => [d.u, d.id]));

let ultimo = 0;
let total = 0;
let conReq = 0;
for (;;) {
  const lote = await db
    .select({
      id: convocatorias.id,
      fuente: convocatorias.fuente,
      titulo: convocatorias.titulo,
      resumen: convocatorias.resumen,
      funciones: convocatorias.funciones,
      requisitos: convocatorias.requisitos,
      documentos: convocatorias.documentos,
      ubicacion: convocatorias.ubicacion,
      region: regiones.nombre,
      regionSlug: regiones.slug,
    })
    .from(convocatorias)
    .innerJoin(regiones, eq(regiones.id, convocatorias.regionId))
    .where(gt(convocatorias.id, ultimo))
    .orderBy(asc(convocatorias.id))
    .limit(300);
  if (!lote.length) break;
  ultimo = lote.at(-1)!.id;

  const urls = lote.flatMap((c) => c.documentos.map((d) => d.url)).filter((u) => /\.pdf$/i.test(u));
  const pdfs = urls.length
    ? new Map(
        (await db.select({ url: documentosArchivados.url, paginas: documentosArchivados.textoPaginas }).from(documentosArchivados).where(inArray(documentosArchivados.url, urls))).map(
          (d) => [d.url, d.paginas],
        ),
      )
    : new Map<string, string[]>();

  for (const c of lote) {
    const origen: SegmentoFuente["origen"] = c.fuente === "manual" || c.fuente === "admin" ? "manual" : "detalle_html";
    const segmentos: SegmentoFuente[] = c.requisitos.map((t) => ({ texto: t, origen }));
    for (const d of c.documentos) {
      const paginas = pdfs.get(d.url);
      if (!paginas) continue;
      paginas.forEach((texto, i) => {
        if (/perfil del puesto|requisitos|formaci[oó]n acad[eé]mica|experiencia/i.test(texto) && i < 8) {
          segmentos.push({ texto: seccionPerfil(texto), origen: "pdf", documentoUrl: d.url, pagina: i + 1 });
        }
      });
    }
    const extraidos = extraerRequisitos(segmentos);
    // Carreras de la convocatoria con el catálogo vigente (mismo criterio que la ingesta).
    const slugsCarreras = carrerasEn(normalizar([c.titulo, c.resumen, ...c.requisitos, ...c.funciones].join(" ")));
    await db.delete(convocatoriaCarreras).where(eq(convocatoriaCarreras.convocatoriaId, c.id));
    const idsCarreras = slugsCarreras.map((s) => idCarrera.get(s)).filter((x): x is number => !!x);
    if (idsCarreras.length) await db.insert(convocatoriaCarreras).values(idsCarreras.map((carreraId) => ({ convocatoriaId: c.id, carreraId })));
    await db.delete(requisitos).where(eq(requisitos.convocatoriaId, c.id));
    if (extraidos.length) {
      conReq++;
      await db.insert(requisitos).values(
        extraidos.map((r) => ({
          convocatoriaId: c.id,
          tipo: r.tipo,
          obligatoriedad: r.obligatoriedad,
          texto: r.texto.slice(0, 400),
          meses: r.meses,
          nivel: r.nivel,
          carreraIds: r.carreras.map((s) => idCarrera.get(s)).filter((x): x is number => !!x),
          origen: r.origen,
          documentoUrl: r.documentoUrl,
          pagina: r.pagina,
          fragmento: r.fragmento,
        })),
      );
    }
    if (c.regionSlug !== "nacional" && c.ubicacion) {
      const l = ubicarEnRegion(`${c.region} - ${c.ubicacion}`, c.region);
      await db
        .update(convocatorias)
        .set({ provinciaId: l.provinciaUbigeo ? idProv.get(l.provinciaUbigeo) ?? null : null, distritoId: l.distritoUbigeo ? idDist.get(l.distritoUbigeo) ?? null : null })
        .where(eq(convocatorias.id, c.id));
    }
    total++;
  }
  console.log(`… ${total} convocatorias reprocesadas`);
}
console.log(`✔ ${total} convocatorias reprocesadas; ${conReq} con requisitos estructurados`);
await cerrarDb();
