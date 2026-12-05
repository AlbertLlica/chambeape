import type { Metadata } from "next";
import { CheckCircle2, FileText } from "lucide-react";
import Link from "next/link";
import { MODALIDADES, NIVELES, REGIMENES, SECTORES, getDb } from "@chambea/core";
import type { SugerenciasCv } from "@chambea/core/cv";
import { alertas, cvs, perfilItems, perfiles, usuarios } from "@chambea/core/schema";
import { enlaceTelegram, telegramActivo } from "@chambea/core/telegram";
import { asc, eq } from "drizzle-orm";
import { getCarreras, getRegiones } from "@/lib/consultas";
import { exigirUsuario } from "@/lib/sesion";
import {
  agregarItem,
  aplicarSugerencias,
  crearAlertaAvanzada,
  eliminarAlerta,
  eliminarCuenta,
  eliminarCv,
  eliminarItem,
  generarCodigoTelegram,
  guardarPerfil,
  subirCv,
} from "./acciones";

export const metadata: Metadata = { title: "Mi perfil profesional", robots: { index: false } };

const campo = "w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm";
const boton = "rounded-lg bg-marca px-4 py-2 text-sm font-semibold text-white hover:bg-marca-oscuro";
const tarjeta = "rounded-xl border border-borde bg-white p-5";
const TIPOS = { formacion: "Formación académica", experiencia: "Experiencia laboral", curso: "Cursos y diplomados", certificacion: "Certificaciones y licencias" } as const;

const MENSAJES_CV: Record<string, string> = {
  ok: "Leímos tu CV. Revisa las sugerencias y aplica solo las que sean correctas.",
  consentimiento: "Para analizar tu CV necesitamos tu autorización expresa (marca la casilla).",
  vacio: "Selecciona un archivo PDF o DOCX.",
  grande: "El archivo supera los 5 MB.",
  formato: "No pudimos leer el archivo. Sube un PDF con texto o un DOCX.",
  escaneado: "Tu CV parece una imagen escaneada: no tiene texto que podamos leer. Sube la versión en PDF con texto o DOCX.",
  limite: "Subiste varios CV en poco tiempo. Inténtalo de nuevo en una hora.",
  ocupado: "Estamos procesando muchos CV en este momento. Inténtalo de nuevo en un minuto.",
};

type SP = Promise<{ cv?: string; eliminar?: string }>;

export default async function Perfil({ searchParams }: { searchParams: SP }) {
  const u = await exigirUsuario("/perfil");
  const sp = await searchParams;
  const db = getDb();
  const [[perfil], items, [cv], misAlertas, [usr], regiones, carreras] = await Promise.all([
    db.select().from(perfiles).where(eq(perfiles.usuarioId, u.id)),
    db.select().from(perfilItems).where(eq(perfilItems.usuarioId, u.id)).orderBy(asc(perfilItems.tipo), asc(perfilItems.inicio)),
    db.select().from(cvs).where(eq(cvs.usuarioId, u.id)),
    db.select().from(alertas).where(eq(alertas.usuarioId, u.id)),
    db.select({ codigo: usuarios.telegramCodigo }).from(usuarios).where(eq(usuarios.id, u.id)),
    getRegiones(),
    getCarreras(),
  ]);
  const idCarrera = new Map(carreras.map((c) => [c.id, c]));
  const idRegion = new Map(regiones.map((r) => [r.id, r]));
  const sel = (ids: number[] | undefined, mapa: Map<number, { slug: string }>) => (ids ?? []).map((i) => mapa.get(i)?.slug).filter(Boolean) as string[];
  const s = cv?.sugerencias as SugerenciasCv | undefined;

  return (
    <div className="contenedor max-w-4xl space-y-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Mi perfil profesional</h1>
          <p className="text-sm text-suave">{u.email}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/mis-oportunidades" className={boton}>Ver mis oportunidades →</Link>
          <form action="/cuenta/salir" method="post">
            <button className="rounded-lg border border-borde px-4 py-2 text-sm">Salir</button>
          </form>
        </div>
      </div>

      {/* ── Datos y preferencias ── */}
      <form action={guardarPerfil} className={`${tarjeta} grid gap-4 md:grid-cols-2`}>
        <h2 className="text-lg font-bold md:col-span-2">Datos y preferencias</h2>
        <label className="text-sm">
          Nombre (opcional)
          <input name="nombre" defaultValue={u.nombre ?? ""} className={campo} maxLength={80} />
        </label>
        <label className="text-sm">
          Grado académico más alto
          <select name="nivel" defaultValue={perfil?.nivel ?? ""} className={campo}>
            <option value="">Sin indicar</option>
            {Object.entries(NIVELES)
              .filter(([k]) => k !== "sin_requisito")
              .map(([k, n]) => (
                <option key={k} value={k}>{n}</option>
              ))}
          </select>
        </label>
        <label className="text-sm">
          Carrera(s) — hasta 5 (Ctrl/⌘ para elegir varias)
          <select name="carreras" multiple size={6} defaultValue={sel(perfil?.carreraIds, idCarrera)} className={campo}>
            {carreras.map((c) => (
              <option key={c.slug} value={c.slug}>{c.nombre}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Regiones donde quieres trabajar (vacío = todas)
          <select name="regiones" multiple size={6} defaultValue={sel(perfil?.regionIds, idRegion)} className={campo}>
            {regiones.map((r) => (
              <option key={r.slug} value={r.slug}>{r.nombre}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Años de experiencia laboral total
          <input name="experienciaAnios" type="number" min={0} max={50} step={0.5} defaultValue={perfil?.experienciaMeses != null ? perfil.experienciaMeses / 12 : ""} className={campo} />
        </label>
        <label className="text-sm">
          …de ellos, en el sector público
          <input name="experienciaPublicaAnios" type="number" min={0} max={50} step={0.5} defaultValue={perfil?.experienciaPublicaMeses != null ? perfil.experienciaPublicaMeses / 12 : ""} className={campo} />
        </label>
        <label className="text-sm">
          Sueldo mínimo esperado (S/)
          <input name="sueldoMin" type="number" min={0} step={100} defaultValue={perfil?.sueldoMin ?? ""} className={campo} />
        </label>
        <fieldset className="text-sm">
          <legend>Modalidad y sector preferidos</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {Object.entries(MODALIDADES).map(([k, n]) => (
              <label key={k} className="flex items-center gap-1">
                <input type="checkbox" name="modalidades" value={k} defaultChecked={perfil?.modalidades.includes(k)} /> {n}
              </label>
            ))}
            {Object.entries(SECTORES).map(([k, n]) => (
              <label key={k} className="flex items-center gap-1">
                <input type="checkbox" name="sectores" value={k} defaultChecked={perfil?.sectores.includes(k)} /> {n}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="text-sm">
          <legend>Colegio profesional</legend>
          <div className="mt-1 flex gap-4">
            <label className="flex items-center gap-1"><input type="checkbox" name="colegiado" defaultChecked={perfil?.colegiado} /> Colegiado(a)</label>
            <label className="flex items-center gap-1"><input type="checkbox" name="habilitado" defaultChecked={perfil?.habilitado} /> Habilitado(a)</label>
          </div>
        </fieldset>
        <label className="text-sm md:col-span-2">
          Habilidades, herramientas e idiomas (separados por comas)
          <textarea name="habilidades" rows={2} defaultValue={perfil?.habilidades.join(", ") ?? ""} placeholder="excel avanzado, sql, autocad, inglés intermedio, siaf" className={campo} />
        </label>
        <div className="md:col-span-2">
          <button className={boton}>Guardar perfil</button>
        </div>
      </form>

      {/* ── Formación, experiencia, cursos y certificaciones ── */}
      <section className={tarjeta}>
        <h2 className="text-lg font-bold">Trayectoria</h2>
        <p className="text-sm text-suave">Los cursos y certificaciones sirven de evidencia para los requisitos de las convocatorias.</p>
        {Object.entries(TIPOS).map(([tipo, nombre]) => {
          const de = items.filter((i) => i.tipo === tipo);
          return (
            <div key={tipo} className="mt-4">
              <h3 className="font-semibold">{nombre}</h3>
              {de.length ? (
                <ul className="mt-1 divide-y divide-borde text-sm">
                  {de.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span>
                        {i.titulo}
                        {i.institucion && <span className="text-suave"> · {i.institucion}</span>}
                        {(i.inicio || i.fin) && <span className="text-suave"> · {i.inicio?.slice(0, 7) ?? "?"} – {i.fin?.slice(0, 7) ?? "actual"}</span>}
                        {i.horas && <span className="text-suave"> · {i.horas} h</span>}
                      </span>
                      <form action={eliminarItem}>
                        <input type="hidden" name="id" value={i.id} />
                        <button className="text-xs text-red-700 hover:underline">Quitar</button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-suave">Nada registrado.</p>
              )}
            </div>
          );
        })}
        <form action={agregarItem} className="mt-5 grid gap-2 rounded-lg bg-fondo p-3 sm:grid-cols-6">
          <select name="tipo" className={`${campo} sm:col-span-2`} aria-label="Tipo">
            {Object.entries(TIPOS).map(([k, n]) => (
              <option key={k} value={k}>{n}</option>
            ))}
          </select>
          <input name="titulo" required placeholder="Título, cargo o curso" className={`${campo} sm:col-span-4`} />
          <input name="institucion" placeholder="Institución o empresa" className={`${campo} sm:col-span-2`} />
          <input name="inicio" type="month" aria-label="Inicio" className={campo} />
          <input name="fin" type="month" aria-label="Fin" className={campo} />
          <input name="horas" type="number" min={1} placeholder="Horas" className={campo} />
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="sectorPublico" /> Sector público</label>
          <button className={`${boton} sm:col-span-6`}>Agregar</button>
        </form>
      </section>

      {/* ── CV ── */}
      <section id="cv" className={tarjeta}>
        <h2 className="text-lg font-bold">Tu CV</h2>
        {sp.cv && MENSAJES_CV[sp.cv] && <p className="mt-2 rounded-lg bg-marca-claro/40 p-3 text-sm">{MENSAJES_CV[sp.cv]}</p>}
        <p className="mt-1 text-sm text-suave">
          Lo usamos solo para sugerirte datos del perfil. <strong>No guardamos el archivo</strong>: solo su texto, que puedes borrar cuando quieras.
        </p>
        {cv && (
          <div className="mt-3 flex items-center justify-between rounded-lg border border-borde p-3 text-sm">
            <span className="flex items-center gap-2"><FileText className="size-4 shrink-0 text-marca" aria-hidden />{cv.nombreArchivo} · subido el {cv.creadoEn.toISOString().slice(0, 10)}</span>
            <form action={eliminarCv}>
              <button className="text-xs text-red-700 hover:underline">Borrar CV</button>
            </form>
          </div>
        )}
        {s && (
          <form action={aplicarSugerencias} className="mt-3 space-y-1 rounded-lg bg-fondo p-3 text-sm">
            <p className="font-semibold">Sugerencias detectadas — marca solo las correctas:</p>
            {s.nivel && <Sug k="nivel" t={`Grado: ${NIVELES[s.nivel]}`} />}
            {s.carreras.length > 0 && <Sug k="carreras" t={`Carreras: ${s.carreras.map((c) => carreras.find((x) => x.slug === c)?.nombre ?? c).join(", ")}`} />}
            {s.experienciaMeses != null && <Sug k="experiencia" t={`Experiencia total: ${(s.experienciaMeses / 12).toFixed(1)} años`} />}
            {s.experienciaPublicaMeses != null && <Sug k="experienciaPublica" t={`Experiencia en el sector público: ${(s.experienciaPublicaMeses / 12).toFixed(1)} años`} />}
            {(s.colegiado || s.habilitado) && <Sug k="colegiatura" t={`${s.colegiado ? "Colegiado(a)" : ""}${s.habilitado ? " y habilitado(a)" : ""}`} />}
            {s.habilidades.length > 0 && <Sug k="habilidades" t={`Habilidades: ${s.habilidades.join(", ")}`} />}
            {s.cursos.length + s.certificaciones.length > 0 && <Sug k="cursos" t={`${s.cursos.length} cursos y ${s.certificaciones.length} certificaciones`} />}
            {s.notas.map((n) => (
              <p key={n} className="text-xs text-suave">ℹ {n}</p>
            ))}
            <button className={`${boton} mt-2`}>Aplicar a mi perfil</button>
          </form>
        )}
        <form action={subirCv} className="mt-4 space-y-2 text-sm">
          <input type="file" name="cv" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required className="block" />
          <label className="flex items-start gap-2">
            <input type="checkbox" name="consentimiento" required className="mt-1" />
            <span>
              Autorizo a {"ChambeaPE"} a tratar los datos de mi CV para sugerirme datos del perfil y calcular mi compatibilidad con convocatorias, conforme a la{" "}
              <Link href="/privacidad" className="text-marca underline">política de privacidad</Link> (Ley N.º 29733). Puedo revocarlo borrando el CV.
            </span>
          </label>
          <button className={boton}>{cv ? "Reemplazar CV" : "Subir CV"}</button>
        </form>
      </section>

      {/* ── Alertas ── */}
      <section className={tarjeta}>
        <h2 className="text-lg font-bold">Alertas personalizadas</h2>
        <p className="text-sm text-suave">Ejemplo: CAS de Ingeniería de Sistemas en Arequipa, desde S/ 3,000 y con compatibilidad de 80 % o más.</p>
        {misAlertas.length > 0 && (
          <ul className="mt-3 divide-y divide-borde text-sm">
            {misAlertas.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <strong>{a.nombre}</strong>{" "}
                  <span className="text-suave">
                    · {a.canal === "telegram" ? "Telegram" : "correo"}
                    {a.filtros.compatibilidadMin ? ` · compatibilidad ≥ ${a.filtros.compatibilidadMin} %` : ""}
                    {a.filtros.sueldoMin ? ` · desde S/ ${a.filtros.sueldoMin.toLocaleString("es-PE")}` : ""}
                  </span>
                </span>
                <form action={eliminarAlerta}>
                  <input type="hidden" name="id" value={a.id} />
                  <button className="text-xs text-red-700 hover:underline">Eliminar</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={crearAlertaAvanzada} className="mt-4 grid gap-2 sm:grid-cols-3">
          <input name="nombre" placeholder="Nombre de la alerta" className={campo} />
          <select name="carrera" className={campo} aria-label="Carrera">
            <option value="">Cualquier carrera</option>
            {carreras.map((c) => (
              <option key={c.slug} value={c.slug}>{c.nombre}</option>
            ))}
          </select>
          <select name="region" className={campo} aria-label="Región">
            <option value="">Cualquier región</option>
            {regiones.map((r) => (
              <option key={r.slug} value={r.slug}>{r.nombre}</option>
            ))}
          </select>
          <select name="regimen" className={campo} aria-label="Régimen">
            <option value="">Cualquier régimen</option>
            {Object.entries(REGIMENES).map(([k, n]) => (
              <option key={k} value={k}>{n}</option>
            ))}
          </select>
          <select name="sector" className={campo} aria-label="Sector">
            <option value="">Público y privado</option>
            {Object.entries(SECTORES).map(([k, n]) => (
              <option key={k} value={k}>{n}</option>
            ))}
          </select>
          <select name="modalidad" className={campo} aria-label="Modalidad">
            <option value="">Cualquier modalidad</option>
            {Object.entries(MODALIDADES).map(([k, n]) => (
              <option key={k} value={k}>{n}</option>
            ))}
          </select>
          <input name="sueldoMin" type="number" min={0} step={100} placeholder="Sueldo mínimo (S/)" className={campo} />
          <input name="compatibilidadMin" type="number" min={0} max={100} placeholder="Compatibilidad mínima (%)" className={campo} />
          <input name="palabras" placeholder="Palabras clave, separadas por comas" className={campo} />
          <select name="canal" className={campo} aria-label="Canal">
            <option value="email">Por correo</option>
            {u.telegramChatId && <option value="telegram">Por Telegram</option>}
          </select>
          <button className={`${boton} sm:col-span-2`}>Crear alerta</button>
        </form>
        {telegramActivo() && (
          <div className="mt-4 rounded-lg bg-fondo p-3 text-sm">
            {u.telegramChatId ? (
              <p className="flex items-center gap-2"><CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden />Telegram vinculado: puedes recibir alertas y avisos de cierre por ahí.</p>
            ) : usr?.codigo ? (
              <p>
                Abre <a href={enlaceTelegram(usr.codigo)} target="_blank" rel="noopener" className="text-marca underline">este enlace en Telegram</a> y pulsa «Iniciar». Se vincula en un par de minutos.
              </p>
            ) : (
              <form action={generarCodigoTelegram}>
                <button className="text-marca underline">Vincular Telegram para recibir alertas gratis</button>
              </form>
            )}
          </div>
        )}
      </section>

      {/* ── Privacidad ── */}
      <section id="privacidad" className={tarjeta}>
        <h2 className="text-lg font-bold">Tus datos</h2>
        <p className="text-sm text-suave">Puedes descargar todo lo que guardamos de ti o eliminar tu cuenta con todos sus datos.</p>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <a href="/perfil/datos" className="rounded-lg border border-borde px-4 py-2 text-sm">Descargar mis datos (JSON)</a>
          <form action={eliminarCuenta} className="flex items-end gap-2">
            <label className="text-xs">
              Escribe ELIMINAR para confirmar
              <input name="confirmar" className={campo} />
            </label>
            <button className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white">Eliminar cuenta</button>
          </form>
        </div>
        {sp.eliminar && <p className="mt-2 text-sm text-red-700">Escribe ELIMINAR en mayúsculas para confirmar.</p>}
      </section>
    </div>
  );
}

function Sug({ k, t }: { k: string; t: string }) {
  return (
    <label className="flex items-center gap-2">
      <input type="checkbox" name={k} /> {t}
    </label>
  );
}
