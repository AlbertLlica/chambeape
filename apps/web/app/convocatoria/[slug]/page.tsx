import type { Metadata } from "next";
import {
  ArrowRight,
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  CircleCheck,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Info,
  ListChecks,
  MapPin,
  Megaphone,
  ShieldAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { botonVariantes } from "@/components/ui/button";
import { evaluarConfiabilidad, hoyLima, MODALIDADES, NIVELES, REGIMENES } from "@chambea/core";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { IconoWhatsApp } from "@/components/ui/icono-whatsapp";
import { cn } from "@/lib/utils";
import { CajaCompatibilidad } from "@/components/CajaCompatibilidad";
import { BotonSalida } from "@/components/BotonSalida";
import { FormAlerta } from "@/components/FormAlerta";
import { AnuncioArticulo, AnuncioTop } from "@/components/Publicidad";
import { JsonLd, Migas } from "@/components/Seo";
import { Iniciales, ListaConvocatorias } from "@/components/Tarjeta";
import { getCambios, getCarreras, getConvocatoria, getRegiones, getRequisitos, similares, type Ficha } from "@/lib/consultas";
import { estadoCierre, fechaLarga, soles } from "@/lib/formato";
import { sitio } from "@/lib/site";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const c = await getConvocatoria((await params).slug);
  if (!c) return {};
  const sueldo = c.sueldo ? ` – ${soles(c.sueldo)}` : "";
  return {
    title: `${c.titulo} – ${c.institucionSiglas ?? c.institucion} (${c.region})${sueldo}`,
    description: (c.resumen ?? `Convocatoria ${REGIMENES[c.regimen]} para ${c.titulo} en ${c.institucion}, ${c.region}.`).slice(0, 155),
    alternates: { canonical: `/convocatoria/${c.slug}` },
    openGraph: { title: c.titulo, description: c.resumen ?? undefined, type: "article" },
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Datos estructurados JobPosting para aparecer en Google for Jobs. */
function jobPosting(c: Ficha) {
  const lista = (xs: string[]) => `<ul>${xs.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`;
  const descripcion = [
    c.resumen && `<p>${esc(c.resumen)}</p>`,
    c.requisitos.length && `<p><b>Requisitos:</b></p>${lista(c.requisitos)}`,
    c.funciones.length && `<p><b>Funciones:</b></p>${lista(c.funciones)}`,
  ]
    .filter(Boolean)
    .join("");
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: c.titulo,
    description: descripcion || `<p>${esc(`${c.titulo} en ${c.institucion}`)}</p>`,
    identifier: { "@type": "PropertyValue", name: c.institucion, value: c.codigoProceso ?? String(c.id) },
    datePosted: c.fechaPublicacion,
    ...(c.fechaCierre && { validThrough: `${c.fechaCierre}T23:59:59-05:00` }),
    employmentType: c.regimen === "practicas" ? "INTERN" : "FULL_TIME",
    hiringOrganization: {
      "@type": "Organization",
      name: c.institucion,
      ...(c.institucionWeb && { sameAs: c.institucionWeb }),
      ...(c.logoUrl && { logo: c.logoUrl }),
    },
    jobLocation: {
      "@type": "Place",
      address: { "@type": "PostalAddress", addressLocality: c.ubicacion ?? c.region, addressRegion: c.region, addressCountry: "PE" },
    },
    ...(c.modalidad === "remoto" && { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: "Perú" } }),
    ...(c.sueldo && {
      baseSalary: { "@type": "MonetaryAmount", currency: "PEN", value: { "@type": "QuantitativeValue", value: c.sueldo, unitText: "MONTH" } },
    }),
    ...(c.vacantes && { totalJobOpenings: c.vacantes }),
    directApply: false,
    url: `${sitio.url}/convocatoria/${c.slug}`,
  };
}

export default async function FichaConvocatoria({ params }: { params: Params }) {
  const c = await getConvocatoria((await params).slug);
  if (!c) notFound();
  const [sim, regiones, carreras, reqs, historial] = await Promise.all([similares(c), getRegiones(), getCarreras(), getRequisitos(c.id), getCambios(c.id)]);
  const senales = evaluarConfiabilidad({
    titulo: c.titulo,
    resumen: c.resumen,
    requisitos: c.requisitos,
    funciones: c.funciones,
    sueldo: c.sueldo,
    nivel: c.nivel,
    fechaPublicacion: c.fechaPublicacion,
    fechaCierre: c.fechaCierre,
    fuenteUrl: c.fuenteUrl,
    fuente: c.fuente,
    institucionTipo: c.institucionTipo,
    institucionVerificada: c.institucionVerificada,
    institucionRuc: c.institucionRuc,
  });
  const e = estadoCierre(c.fechaCierre);
  const vigente = c.estado === "publicada" && e.tono !== "vencida";

  const etapas = ordenarEtapas(c.etapas);
  const ubicacion = [c.distrito, c.provincia, c.region].filter(Boolean).join(", ") || c.ubicacion || c.region;
  const textoSalida = soloListaServir(c) ? "Buscar en Talento Perú" : "Ir a la convocatoria oficial";
  const compartir = `https://wa.me/?text=${encodeURIComponent(`${c.titulo} — ${c.institucion}\n${sitio.url}/convocatoria/${c.slug}`)}`;
  const secciones = [
    { id: "resumen", texto: "Resumen", si: Boolean(c.resumen) },
    { id: "requisitos", texto: "Requisitos", si: c.requisitos.length > 0 || reqs.length > 0 },
    { id: "funciones", texto: "Funciones", si: c.funciones.length > 0 },
    { id: "cronograma", texto: "Cronograma", si: etapas.length > 0 },
    { id: "documentos", texto: "Documentos", si: c.documentos.length > 0 },
    { id: "postular", texto: "Cómo postular", si: true },
  ].filter((s) => s.si);

  return (
    <div className="pb-24 lg:pb-0">
      {vigente && <JsonLd datos={jobPosting(c)} />}

      {/* ---------- Cabecera: qué es, cuánto paga, hasta cuándo y el botón para postular ---------- */}
      <section className="border-b border-borde bg-gradient-to-b from-marca-claro/50 to-fondo">
        <div className="contenedor pt-4 pb-6">
          <Migas
            items={[
              { nombre: "Trabajos", href: "/trabajos" },
              { nombre: c.region, href: `/trabajos/${c.regionSlug}` },
              { nombre: c.titulo, href: `/convocatoria/${c.slug}` },
            ]}
          />
          {!vigente && (
            <Alert tono="aviso" className="mb-4">
              Esta convocatoria ya cerró ({e.texto.toLowerCase()}). Abajo tienes convocatorias similares vigentes.
            </Alert>
          )}
          <div className="rounded-2xl border border-borde bg-white p-5 shadow-sm md:p-6">
            <div className="flex gap-4">
              <span className="hidden sm:block">
                <Iniciales nombre={c.institucion} siglas={c.institucionSiglas} logoUrl={c.logoUrl} grande />
              </span>
              <div className="min-w-0 flex-1">
                <Link href={`/institucion/${c.institucionSlug}`} className="flex items-center gap-2 text-sm font-medium text-suave hover:text-marca">
                  <span className="sm:hidden">
                    <Iniciales nombre={c.institucion} siglas={c.institucionSiglas} logoUrl={c.logoUrl} />
                  </span>
                  <Building2 className="hidden size-4 shrink-0 sm:block" aria-hidden />
                  {c.institucion}
                </Link>
                <h1 className="mt-2 text-xl leading-tight font-bold sm:mt-1 md:text-2xl lg:text-[1.75rem]">{c.titulo}</h1>
                {c.codigoProceso && <p className="mt-1 text-sm text-suave">{c.codigoProceso}</p>}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tono={e.tono}>
                    <Clock aria-hidden />
                    {e.texto}
                  </Badge>
                  <Badge>{REGIMENES[c.regimen]}</Badge>
                  {c.nivel !== "sin_requisito" && <Badge>{NIVELES[c.nivel]}</Badge>}
                  <Badge>{MODALIDADES[c.modalidad]}</Badge>
                  <Badge>{c.institucionTipo === "publica" ? "Sector público" : "Sector privado"}</Badge>
                </div>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Hecho Icono={Banknote} t="Sueldo mensual" v={c.sueldo ? soles(c.sueldo) : "Ver bases"} destacado={!!c.sueldo} />
              <Hecho Icono={CalendarClock} t="Postula hasta" v={c.fechaCierre ? fechaLarga(c.fechaCierre) : "Ver bases"} alerta={e.tono === "urgente"} />
              <Hecho Icono={MapPin} t="Ubicación" v={ubicacion} />
              <Hecho Icono={Users} t="Vacantes" v={c.vacantes ? String(c.vacantes) : "Ver bases"} />
            </dl>

            {vigente && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <BotonSalida id={c.id} titulo={c.titulo} className="w-full sm:w-auto">
                  {textoSalida}
                </BotonSalida>
                <a href={compartir} target="_blank" rel="noopener" className={botonVariantes({ variante: "whatsapp", tamano: "lg", className: "w-full sm:w-auto [&_svg]:size-5" })}>
                  <IconoWhatsApp />
                  Compartir por WhatsApp
                </a>
              </div>
            )}
            <p className="mt-4 text-xs text-suave">
              Fuente oficial: {fuentes(c).join(" · ")} · Actualizado el {fechaLarga(new Date(c.actualizadoEn).toISOString().slice(0, 10))}
            </p>
          </div>
        </div>
      </section>

      <div className="contenedor grid grid-cols-1 gap-8 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0 space-y-5">
          {/* Índice de secciones: en fichas largas lleva directo a lo que busca la persona */}
          <nav aria-label="Secciones" className="sticky top-14 z-20 -mx-4 flex gap-1 overflow-x-auto border-b border-borde bg-fondo/95 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:bg-white/95 sm:px-2">
            {secciones.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-suave transition hover:bg-marca-claro hover:text-marca-oscuro">
                {s.texto}
              </a>
            ))}
          </nav>

          {senales.length > 0 && (
            <Alert tono={senales.some((x) => x.nivel === "alta") ? "aviso" : "info"}>
              <ul className="space-y-1">
                {senales.map((x) => (
                  <li key={x.mensaje}>{x.mensaje}</li>
                ))}
              </ul>
            </Alert>
          )}

          {c.resumen && (
            <Bloque id="resumen" titulo="Resumen" Icono={Info}>
              <p className="leading-relaxed">{c.resumen}</p>
            </Bloque>
          )}

          <AnuncioArticulo />

          {(c.requisitos.length > 0 || reqs.length > 0) && (
            <Bloque id="requisitos" titulo="Requisitos" Icono={ListChecks}>
              {c.requisitos.length > 0 && <Lista items={c.requisitos} />}
              {reqs.length > 0 &&
                (c.requisitos.length > 0 ? (
                  <details className="group mt-4 border-t border-borde pt-4">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-marca">
                      <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
                      Ver requisitos citados de las bases ({reqs.length})
                    </summary>
                    <RequisitosEstructurados reqs={reqs} />
                  </details>
                ) : (
                  <RequisitosEstructurados reqs={reqs} />
                ))}
            </Bloque>
          )}

          {c.funciones.length > 0 && (
            <Bloque id="funciones" titulo="Funciones principales" Icono={Briefcase}>
              <Lista items={c.funciones} />
            </Bloque>
          )}

          {c.carreras.length > 0 && (
            <Bloque titulo="Carreras que pueden postular" Icono={GraduationCap}>
              <div className="flex flex-wrap gap-2">
                {c.carreras.map((k) => (
                  <Link key={k.slug} href={`/trabajos/${c.regionSlug}/${k.slug}`} className="rounded-full border border-borde bg-white px-3 py-1 text-sm transition hover:border-marca hover:text-marca">
                    {k.nombre}
                  </Link>
                ))}
              </div>
            </Bloque>
          )}

          {etapas.length > 0 && (
            <Bloque id="cronograma" titulo="Cronograma" Icono={CalendarDays}>
              <ol className="space-y-0">
                {etapas.map((et, i) => (
                  <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < etapas.length - 1 && <span className="absolute top-6 left-[11px] h-[calc(100%-1rem)] w-0.5 bg-borde" aria-hidden />}
                    <span
                      className={cn(
                        "z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2",
                        et.estado === "pasada" && "border-slate-300 bg-slate-100 text-slate-400",
                        et.estado === "actual" && "border-acento bg-acento text-white",
                        et.estado === "futura" && "border-marca bg-white text-marca",
                      )}
                      aria-hidden
                    >
                      {et.estado === "pasada" ? <Check className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current" />}
                    </span>
                    <div className={cn("min-w-0", et.estado === "pasada" && "text-suave")}>
                      <p className="font-medium">
                        {et.nombre}
                        {et.estado === "actual" && <Badge tono="pronto" className="ml-2 align-middle">Próxima etapa</Badge>}
                      </p>
                      <p className="text-sm text-suave">{et.fecha ? fechaLarga(et.fecha) : "Según bases"}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Bloque>
          )}

          {historial.length > 0 && (
            <Bloque titulo="Cambios y comunicados" Icono={Megaphone}>
              <ul className="space-y-2 text-sm">
                {historial.map((h) => (
                  <li key={h.id}>
                    <span className="text-suave">{fechaLarga(h.detectadoEn.toISOString().slice(0, 10))} · </span>
                    {describirCambio(h.campo, h.antes, h.despues)}
                    {h.url && h.campo === "comunicado" && (
                      <>
                        {" "}
                        <a href={h.url} target="_blank" rel="nofollow noopener" className="inline-flex items-center gap-1 text-marca underline">
                          ver comunicado
                          <ExternalLink className="size-3" aria-hidden />
                        </a>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Bloque>
          )}

          {c.documentos.length > 0 && (
            <Bloque id="documentos" titulo="Documentos oficiales" Icono={FileText}>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {c.documentos.map((d) => (
                  <li key={d.url}>
                    <a
                      href={d.url}
                      target="_blank"
                      rel="nofollow noopener"
                      className="flex h-full items-center gap-3 rounded-lg border border-borde bg-fondo p-3 transition hover:border-marca hover:text-marca"
                    >
                      <FileText className="size-5 shrink-0 text-marca" aria-hidden />
                      <span className="min-w-0 flex-1">{d.titulo}</span>
                      <ExternalLink className="size-3.5 shrink-0 text-suave" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </Bloque>
          )}

          <Bloque id="postular" titulo="¿Cómo postular?" Icono={BookOpen}>
            <ol className="space-y-3 text-sm">
              {[
                "Lee las bases completas en la publicación oficial.",
                "Prepara tu CV documentado y los anexos que pida la entidad (DNI, declaraciones juradas, constancias).",
                "Envía tu postulación por el canal oficial antes de la fecha de cierre.",
              ].map((paso, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-marca-claro text-xs font-bold text-marca-oscuro">{i + 1}</span>
                  <span className="pt-0.5">{paso}</span>
                </li>
              ))}
            </ol>
            {soloListaServir(c) && (
              // Talento Perú no tiene URL por aviso (el detalle depende de la sesión): se explica cómo ubicarlo.
              <div className="mt-4 rounded-lg bg-marca-claro/40 p-3 text-sm">
                <p className="font-semibold">Cómo encontrar este aviso en Talento Perú</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                  <li>Abre Talento Perú con el botón de abajo.</li>
                  <li>
                    En «Entidad», escribe <strong>{c.institucionSiglas ?? c.institucion}</strong>
                    {avisoServir(c) ? <> y busca el aviso <strong>N.° {avisoServir(c)}</strong></> : <> y busca «{c.titulo}»</>}.
                  </li>
                  <li>Pulsa «Ver más» para ver las bases y el enlace de postulación.</li>
                </ol>
                <a
                  href={`https://www.gob.pe/busquedas?term=${encodeURIComponent(`convocatoria ${c.institucionSiglas ?? c.institucion} ${numeroConvocatoria(c) ?? c.titulo}`)}`}
                  target="_blank"
                  rel="nofollow noopener"
                  className="mt-2 inline-flex items-center gap-1 text-marca underline underline-offset-2"
                >
                  Buscar las bases en gob.pe
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {vigente && (
                <BotonSalida id={c.id} titulo={c.titulo}>
                  {textoSalida}
                </BotonSalida>
              )}
              <Link href="/guias/como-postular-a-una-convocatoria-cas" className={botonVariantes({ variante: "contorno", tamano: "lg" })}>
                <BookOpen aria-hidden />
                Guía paso a paso
              </Link>
            </div>
            <p className="mt-4 flex items-start gap-2 text-xs text-suave">
              <ShieldAlert className="mt-px size-4 shrink-0 text-amber-600" aria-hidden />
              <span>Ninguna convocatoria pública cobra por postular. Si te piden dinero, es una estafa. {sitio.nombre} no participa en la selección.</span>
            </p>
          </Bloque>

          <AnuncioTop />

          {sim.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">Convocatorias similares</h2>
              <ListaConvocatorias items={sim} conAnuncios={false} />
              <Link href={`/trabajos/${c.regionSlug}`} className={botonVariantes({ variante: "contorno", className: "mt-3" })}>
                Ver todos los trabajos en {c.region}
                <ArrowRight aria-hidden />
              </Link>
            </section>
          )}
        </article>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          {vigente && (
            <div className="hidden rounded-xl border border-borde bg-white p-4 shadow-sm lg:block">
              <p className="text-xs text-suave">Sueldo mensual</p>
              <p className={cn("text-2xl font-bold", c.sueldo ? "text-emerald-700" : "text-suave")}>{c.sueldo ? soles(c.sueldo) : "Ver bases"}</p>
              <p className="mt-2 flex items-center gap-1.5 text-sm">
                <CalendarClock className="size-4 text-suave" aria-hidden />
                {c.fechaCierre ? <>Hasta el {fechaLarga(c.fechaCierre)}</> : "Cierre según bases"}
              </p>
              <Badge tono={e.tono} className="mt-2">
                <Clock aria-hidden />
                {e.texto}
              </Badge>
              <BotonSalida id={c.id} titulo={c.titulo} className="mt-4 w-full">
                {textoSalida}
              </BotonSalida>
            </div>
          )}
          <CajaCompatibilidad id={c.id} slug={c.slug} />
          <FormAlerta
            regiones={regiones}
            carreras={carreras}
            regionInicial={c.regionSlug}
            carreraInicial={c.carreras[0]?.slug}
            titulo="Avísame de convocatorias parecidas"
            compacto
          />
        </aside>
      </div>

      {/* Celular: el botón para postular siempre a mano */}
      {vigente && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-borde bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className={cn("truncate text-sm font-bold", c.sueldo ? "text-emerald-700" : "text-tinta")}>{c.sueldo ? `${soles(c.sueldo)} al mes` : "Sueldo en las bases"}</p>
              <p className="truncate text-xs text-suave">{e.texto}</p>
            </div>
            <BotonSalida id={c.id} titulo={c.titulo} tamano="md">
              Postular
            </BotonSalida>
          </div>
        </div>
      )}
    </div>
  );
}

type Etapa = Ficha["etapas"][number];

/** Cronograma en orden de fechas y con el estado de cada etapa respecto de hoy. */
function ordenarEtapas(etapas: Etapa[]) {
  const hoy = hoyLima();
  const ordenadas = [...etapas].sort((a, b) => (a.fecha ?? "9999").localeCompare(b.fecha ?? "9999"));
  const iActual = ordenadas.findIndex((x) => x.fecha && x.fecha >= hoy);
  return ordenadas.map((x, i) => ({
    ...x,
    estado: (x.fecha && x.fecha < hoy ? "pasada" : i === iActual ? "actual" : "futura") as "pasada" | "actual" | "futura",
  }));
}

function Bloque({ id, titulo, Icono, children }: { id?: string; titulo: string; Icono: LucideIcon; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-32 rounded-xl border border-borde bg-white p-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
        <Icono className="size-5 text-marca" aria-hidden />
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function Hecho({ Icono, t, v, destacado, alerta }: { Icono: LucideIcon; t: string; v: string; destacado?: boolean; alerta?: boolean }) {
  return (
    <div className={cn("flex gap-3 rounded-xl bg-fondo p-3", alerta && "bg-red-50")}>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-marca shadow-xs", alerta && "text-red-600")}>
        <Icono className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-suave">{t}</dt>
        <dd className={cn("text-sm font-semibold leading-snug", destacado && "text-base text-emerald-700", alerta && "text-red-700")}>{v}</dd>
      </div>
    </div>
  );
}

/** Dominios de origen: la web de la entidad y, si aplica, Talento Perú (SERVIR). */
function fuentes(c: Ficha) {
  const host = (u: string) => {
    try {
      return new URL(u).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  };
  const lista = [c.fuenteUrl, ...c.documentos.map((d) => d.url)].map((u) =>
    u.includes("servir.gob.pe") ? "Talento Perú (SERVIR)" : host(u),
  );
  return [...new Set(lista.filter((x): x is string => !!x && !/^(wa.me|api.whatsapp.com|bit.ly)$/.test(x)))];
}

/** La entidad no dejó enlace propio: la única salida es la lista general de Talento Perú. */
const soloListaServir = (c: Ficha) => c.fuenteUrl.includes("servir.gob.pe");
const avisoServir = (c: Ficha) => c.codigoProceso?.match(/Talento Perú N\.° (\d+)/)?.[1] ?? null;
const numeroConvocatoria = (c: Ficha) => c.codigoProceso?.split(" · ")[0].replace(/^Talento Perú.*/, "") || null;

function Lista({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((r, i) => (
        <li key={i} className="flex gap-2.5">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-marca" aria-hidden />
          <span>{r}</span>
        </li>
      ))}
    </ul>
  );
}

const TIPOS_REQ: Record<string, string> = {
  formacion: "Formación",
  experiencia_general: "Experiencia general",
  experiencia_especifica: "Experiencia específica",
  experiencia_publica: "Experiencia en el sector público",
  colegiatura: "Colegiatura / habilitación",
  curso: "Cursos y especializaciones",
  certificacion: "Certificaciones",
  conocimiento: "Conocimientos",
  licencia: "Licencias",
  otro: "Otros",
};

type Req = Awaited<ReturnType<typeof getRequisitos>>[number];

/** Requisitos clasificados, cada uno con su evidencia: de dónde salió (detalle o PDF y página). */
function RequisitosEstructurados({ reqs }: { reqs: Req[] }) {
  const grupos = Object.entries(TIPOS_REQ)
    .map(([tipo, nombre]) => ({ tipo, nombre, items: reqs.filter((r) => r.tipo === tipo) }))
    .filter((g) => g.items.length);
  return (
    <div className="mt-4 border-t border-borde pt-4 first:mt-0 first:border-0 first:pt-0">
      <p className="mb-3 text-xs text-suave">
        Extraídos automáticamente y citados textualmente de la fuente. No reemplazan a las bases: ante cualquier duda, manda lo publicado por la entidad.
      </p>
      <dl className="space-y-3 text-sm">
        {grupos.map((g) => (
          <div key={g.tipo}>
            <dt className="mb-1 font-semibold">{g.nombre}</dt>
            {g.items.map((r) => (
              <dd key={r.id} className="mb-1 border-l-2 border-marca-claro pl-3 text-slate-700">
                «{r.fragmento}»{r.obligatoriedad === "deseable" && <span className="ml-1 rounded bg-slate-100 px-1 text-xs">deseable</span>}
                <span className="ml-1 text-xs text-suave">
                  —{" "}
                  {r.origen === "pdf" && r.documentoUrl ? (
                    <a href={`${r.documentoUrl}#page=${r.pagina ?? 1}`} target="_blank" rel="nofollow noopener" className="underline">
                      bases PDF, pág. {r.pagina}
                    </a>
                  ) : r.origen === "manual" ? (
                    "registrado por el editor"
                  ) : (
                    "detalle de la publicación"
                  )}
                </span>
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </div>
  );
}

const NOMBRE_CAMPO: Record<string, string> = {
  titulo: "el título",
  sueldo: "la remuneración",
  vacantes: "las vacantes",
  fechaCierre: "la fecha de cierre",
  estado: "el estado",
  etapas: "el cronograma",
  requisitos: "los requisitos",
  documentos: "los documentos",
  modalidad: "la modalidad",
  regionId: "la ubicación",
};

function describirCambio(campo: string, antes: unknown, despues: unknown): string {
  if (campo === "comunicado") return `La entidad publicó: ${(despues as { titulo?: string })?.titulo ?? "un comunicado"}.`;
  const simple = (v: unknown) => (v == null ? "sin dato" : typeof v === "object" ? null : String(v));
  const a = simple(antes);
  const d = simple(despues);
  if (campo === "fechaCierre" || campo === "sueldo" || campo === "vacantes" || campo === "estado") {
    return `Cambió ${NOMBRE_CAMPO[campo]}: ${a} → ${d}.`;
  }
  return `Se actualizó ${NOMBRE_CAMPO[campo] ?? campo}.`;
}
