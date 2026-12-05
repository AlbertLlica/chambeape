import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, raizMonorepo } from "./db";
import { documentosArchivados } from "./schema";

/**
 * Archivo de documentos originales (bases en PDF). Conserva el archivo y su texto por página
 * para poder citar de dónde salió cada requisito y detectar cambios en las bases (misma URL,
 * distinto sha256).
 *
 * Almacén: carpeta local (ALMACEN_DIR, por defecto .data/documentos; en Docker, un volumen).
 * Para Cloudflare R2/S3 basta con reemplazar `escribir()`; la clave ya es el sha256.
 * ARCHIVAR_PDF=0 desactiva la copia del archivo (se guarda igual el texto y la huella).
 */

const dirAlmacen = () => path.resolve(raizMonorepo(), process.env.ALMACEN_DIR || ".data/documentos");

function escribir(clave: string, datos: Uint8Array): string | null {
  if (process.env.ARCHIVAR_PDF === "0") return null;
  const dir = path.join(dirAlmacen(), clave.slice(0, 2));
  mkdirSync(dir, { recursive: true });
  const ruta = path.join(dir, clave);
  writeFileSync(ruta, datos);
  return path.relative(dirAlmacen(), ruta).replace(/\\/g, "/");
}

export type DocumentoLeido = { textoPaginas: string[]; escaneado: boolean; cambio: boolean; sha256: string };

/**
 * Registra un PDF descargado. Devuelve su texto por página y si cambió respecto de la última
 * versión archivada con la misma URL (p. ej. la entidad reemplazó las bases).
 */
export async function archivarPdf(url: string, datos: Uint8Array): Promise<DocumentoLeido> {
  const sha256 = createHash("sha256").update(datos).digest("hex");
  const db = getDb();
  const [previo] = await db.select().from(documentosArchivados).where(eq(documentosArchivados.url, url)).limit(1);
  if (previo && previo.sha256 === sha256) return { textoPaginas: previo.textoPaginas, escaneado: previo.escaneado, cambio: false, sha256 };

  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(datos.slice(), { verbosity: 0 } as never);
  const { text, totalPages } = await extractText(pdf, { mergePages: false });
  await (pdf as { destroy?: () => Promise<void> }).destroy?.();
  const textoPaginas = (text as string[]).map((t) => t.replace(/[ \t]+/g, " ").trim());
  // Sin texto: PDF escaneado (imagen). Queda marcado para OCR (ver docs/04-extraccion-y-pdf.md).
  const escaneado = textoPaginas.join("").length < 200;
  const ruta = escribir(sha256, datos);

  const valores = { url, sha256, ruta, bytes: datos.byteLength, paginas: totalPages, textoPaginas, escaneado, descargadoEn: new Date() };
  await db.insert(documentosArchivados).values(valores).onConflictDoUpdate({ target: documentosArchivados.url, set: valores });
  return { textoPaginas, escaneado, cambio: Boolean(previo), sha256 };
}
