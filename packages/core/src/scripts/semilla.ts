import { eq, sql } from "drizzle-orm";
import { CARRERAS, REGION_NACIONAL, REGIONES, carreraSlug } from "../catalogos";
import { cerrarDb, getDb } from "../db";
import { importarLote, type ConvocatoriaEntrada } from "../ingesta";
import { carreras, distritos, provincias, regiones } from "../schema";
import { hoyLima, normalizar, slugify } from "../texto";
import { leerUbigeo, nombrePropio } from "../ubigeo";

const db = getDb();

await db
  .insert(regiones)
  .values([...REGIONES, REGION_NACIONAL])
  .onConflictDoUpdate({ target: regiones.slug, set: { nombre: sql`excluded.nombre`, orden: sql`excluded.orden` } });

await db
  .insert(carreras)
  .values(CARRERAS.map((c) => ({ nombre: c.nombre, slug: carreraSlug(c.nombre), sinonimos: c.sinonimos, area: c.area })))
  .onConflictDoUpdate({
    target: carreras.slug,
    set: { nombre: sql`excluded.nombre`, sinonimos: sql`excluded.sinonimos`, area: sql`excluded.area` },
  });
// Especialidades: enlaza cada carrera con su carrera padre (taxonomía área → carrera → especialidad).
const idCarrera = new Map((await db.select({ id: carreras.id, slug: carreras.slug }).from(carreras)).map((c) => [c.slug, c.id]));
for (const c of CARRERAS.filter((x) => x.padre)) {
  await db
    .update(carreras)
    .set({ padreId: idCarrera.get(carreraSlug(c.padre!)) ?? null })
    .where(eq(carreras.slug, carreraSlug(c.nombre)));
}

// Provincias y distritos (ubigeo INEI).
const idRegion = new Map((await db.select({ id: regiones.id, nombre: regiones.nombre }).from(regiones)).map((r) => [normalizar(r.nombre), r.id]));
const filas = leerUbigeo();
const provs = [...new Map(filas.map((f) => [f.ubigeo.slice(0, 4), f])).values()];
for (let i = 0; i < provs.length; i += 200) {
  await db
    .insert(provincias)
    .values(
      provs.slice(i, i + 200).map((f) => ({
        ubigeo: f.ubigeo.slice(0, 4),
        nombre: nombrePropio(f.provincia),
        slug: slugify(f.provincia),
        regionId: idRegion.get(normalizar(f.departamento))!,
      })),
    )
    .onConflictDoUpdate({ target: provincias.ubigeo, set: { nombre: sql`excluded.nombre`, slug: sql`excluded.slug` } });
}
const idProv = new Map((await db.select({ id: provincias.id, ubigeo: provincias.ubigeo }).from(provincias)).map((p) => [p.ubigeo, p.id]));
for (let i = 0; i < filas.length; i += 300) {
  await db
    .insert(distritos)
    .values(
      filas.slice(i, i + 300).map((f) => ({
        ubigeo: f.ubigeo,
        nombre: nombrePropio(f.distrito),
        slug: slugify(f.distrito),
        provinciaId: idProv.get(f.ubigeo.slice(0, 4))!,
      })),
    )
    .onConflictDoUpdate({ target: distritos.ubigeo, set: { nombre: sql`excluded.nombre`, slug: sql`excluded.slug` } });
}

console.log(`✔ Catálogos: ${REGIONES.length + 1} regiones, ${CARRERAS.length} carreras, ${provs.length} provincias, ${filas.length} distritos`);

if (process.argv.includes("--demo")) {
  // Datos de DEMOSTRACIÓN para desarrollo. No ejecutar en producción.
  const plantillas: Omit<ConvocatoriaEntrada, "fuenteUrl" | "fechaCierre" | "fechaPublicacion">[] = [
    { titulo: "Médico Cirujano", institucion: "Red de Salud San Francisco", siglas: "RSSF", region: "Ayacucho", regimen: "cas", sueldo: 5500, vacantes: 2, resumen: "Atención médica integral en establecimientos del primer nivel de atención.", requisitos: ["Título de Médico Cirujano", "Colegiatura y habilitación vigente", "SERUMS concluido", "Experiencia mínima de 1 año en el sector salud"] },
    { titulo: "Licenciado(a) en Enfermería", institucion: "Red de Salud San Francisco", siglas: "RSSF", region: "Ayacucho", regimen: "cas", sueldo: 3500, vacantes: 3, resumen: "Cuidado de enfermería en servicios de emergencia y hospitalización.", requisitos: ["Título de Licenciada(o) en Enfermería", "Colegiatura y habilitación vigente", "SERUMS concluido"] },
    { titulo: "Técnico en Enfermería", institucion: "Hospital Regional de Huancavelica", region: "Huancavelica", regimen: "cas", sueldo: 2000, vacantes: 4, requisitos: ["Título de Técnico en Enfermería", "Experiencia de 6 meses en el sector salud"] },
    { titulo: "Trabajador de Servicio I", institucion: "UGEL Pacasmayo", region: "La Libertad", regimen: "d276", vacantes: 1, requisitos: ["Secundaria completa", "Disponibilidad inmediata"] },
    { titulo: "Ingeniero Civil I", institucion: "Municipalidad Distrital de Paucar del Sara Sara", region: "Ayacucho", regimen: "cas", sueldo: 3000, requisitos: ["Título de Ingeniero Civil", "Colegiado y habilitado", "Experiencia en obras públicas"] },
    { titulo: "Chofer I", institucion: "Municipalidad Provincial de Huancayo", siglas: "MPH", region: "Junín", regimen: "d728", sueldo: 2500, requisitos: ["Secundaria completa", "Licencia de conducir A-IIIb vigente", "Experiencia como chofer de 2 años"] },
    { titulo: "Jefe de Secretaría General", institucion: "Municipalidad Distrital de Maras", region: "Cusco", regimen: "cas", sueldo: 3700, requisitos: ["Título de Abogado", "Experiencia en gestión pública de 3 años"] },
    { titulo: "Practicante de Contabilidad", institucion: "Gobierno Regional de Arequipa", siglas: "GRA", region: "Arequipa", regimen: "practicas", sueldo: 1130, vacantes: 2, requisitos: ["Estudiante de los últimos ciclos de Contabilidad", "Manejo de Excel intermedio"] },
    { titulo: "Practicante Profesional de Derecho", institucion: "Poder Judicial - Corte Superior de Lima", region: "Lima", regimen: "practicas", sueldo: 1300, vacantes: 5, requisitos: ["Egresado de Derecho (hasta 12 meses de egreso)"] },
    { titulo: "Especialista en Proyectos de Inversión", institucion: "Universidad Nacional Micaela Bastidas de Apurímac", siglas: "UNAMBA", region: "Apurímac", regimen: "d276", requisitos: ["Título profesional en Economía, Ingeniería Civil o Administración", "Experiencia en formulación de proyectos de inversión"] },
    { titulo: "Analista de Sistemas", institucion: "Superintendencia Nacional de Aduanas y de Administración Tributaria", siglas: "SUNAT", region: "Lima", regimen: "d728", sueldo: 6500, modalidad: "hibrido", requisitos: ["Bachiller en Ingeniería de Sistemas o Informática", "Conocimiento de Java y SQL", "Experiencia de 2 años"] },
    { titulo: "Vigilante", institucion: "Universidad Nacional de Huancavelica", siglas: "UNH", region: "Huancavelica", regimen: "cas", sueldo: 1664, requisitos: ["Secundaria completa", "Experiencia en seguridad"] },
    { titulo: "Docente de Educación Primaria", institucion: "UGEL 13 Yauyos", region: "Lima", regimen: "otro", sueldo: 2800, requisitos: ["Título de Profesor en Educación Primaria", "Inscrito en el Registro Nacional de Títulos"] },
    { titulo: "Asistente Administrativo", institucion: "Municipalidad Provincial de Trujillo", siglas: "MPT", region: "La Libertad", regimen: "cas", sueldo: 2200, requisitos: ["Bachiller en Administración o Contabilidad", "Experiencia de 1 año en el sector público"] },
    { titulo: "Operario de Mantenimiento", institucion: "EPS Grau", region: "Piura", regimen: "d728", sueldo: 1800, requisitos: ["Secundaria completa", "Experiencia en gasfitería o electricidad"] },
    { titulo: "Supervisor de Seguridad Minera", institucion: "Compañía Minera Andina (demo)", region: "Pasco", regimen: "privado", institucionTipo: "privada", sueldo: 7000, requisitos: ["Ingeniero de Minas titulado y colegiado", "Experiencia de 3 años en minería subterránea"] },
    { titulo: "Obstetra", institucion: "Dirección Regional de Salud Puno", siglas: "DIRESA Puno", region: "Puno", regimen: "cas", sueldo: 3200, requisitos: ["Título de Obstetra", "Habilitación vigente", "SERUMS concluido"] },
    { titulo: "Psicólogo(a)", institucion: "Centro de Emergencia Mujer - MIMP", region: "Loreto", regimen: "cas", sueldo: 3800, requisitos: ["Título de Psicólogo", "Colegiatura vigente", "Experiencia en atención de casos de violencia"] },
    { titulo: "Auxiliar Administrativo", institucion: "Gobierno Regional de San Martín", region: "San Martín", regimen: "cas", sueldo: 1500, requisitos: ["Secundaria completa o estudios técnicos", "Manejo de Office"] },
    { titulo: "Ingeniero Ambiental", institucion: "Organismo de Evaluación y Fiscalización Ambiental", siglas: "OEFA", region: "Lima", regimen: "cas", sueldo: 6000, requisitos: ["Título de Ingeniero Ambiental", "Experiencia en fiscalización ambiental de 2 años"] },
    { titulo: "Técnico en Farmacia", institucion: "Hospital Regional Lambayeque", region: "Lambayeque", regimen: "cas", sueldo: 1900, requisitos: ["Título de Técnico en Farmacia", "Experiencia de 1 año"] },
    { titulo: "Comunicador Social", institucion: "Municipalidad Provincial de Tacna", region: "Tacna", regimen: "cas", sueldo: 2800, requisitos: ["Bachiller en Ciencias de la Comunicación", "Manejo de redes sociales"] },
    { titulo: "Ingeniero Agrónomo", institucion: "SENASA", region: "Cajamarca", regimen: "cas", sueldo: 4500, requisitos: ["Título de Ingeniero Agrónomo", "Colegiado y habilitado"] },
    { titulo: "Nutricionista", institucion: "Programa Nacional de Alimentación Escolar", siglas: "PNAE", region: "Ucayali", regimen: "cas", sueldo: 4000, requisitos: ["Título de Licenciado en Nutrición", "Habilitación vigente"] },
  ];
  const hoy = hoyLima();
  const entradas: ConvocatoriaEntrada[] = plantillas.map((p, i) => ({
    ...p,
    resumen: p.resumen ?? `Convocatoria de demostración para el puesto de ${p.titulo}. Revisa las bases oficiales antes de postular.`,
    fuenteUrl: `https://example.com/demo/convocatoria-${i + 1}`,
    fechaPublicacion: hoyLima(-(i % 5)),
    fechaCierre: hoyLima(i % 9 === 0 ? 0 : (i % 12) + 1),
    documentos: [{ titulo: "Bases de la convocatoria (PDF)", url: `https://example.com/demo/bases-${i + 1}.pdf` }],
    etapas: [
      { nombre: "Postulación", fecha: hoyLima((i % 12) + 1) },
      { nombre: "Evaluación curricular", fecha: hoyLima((i % 12) + 4) },
      { nombre: "Entrevista personal", fecha: hoyLima((i % 12) + 7) },
    ],
    destacadoHasta: i === 10 ? new Date(Date.now() + 7 * 864e5).toISOString() : null,
  }));
  const r = await importarLote(entradas);
  console.log(`✔ Demo (${hoy}): ${r.creadas} creadas, ${r.actualizadas} actualizadas, ${r.errores.length} errores`);
  if (r.errores.length) console.log(r.errores);
}

await cerrarDb();
