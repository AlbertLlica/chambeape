import assert from "node:assert/strict";
import { test } from "node:test";
import { analizarCv, mesesSinSolapar } from "../src/cv";
import { calcularCompatibilidad, type OfertaMatch, type PerfilMatch } from "../src/compatibilidad";
import { evaluarConfiabilidad } from "../src/confiabilidad";
import { extraerRequisitos, mesesEn } from "../src/requisitos";
import { normalizar } from "../src/texto";
import { ubicarEnRegion } from "../src/ubigeo";

test("mesesEn lee cantidades en número, palabra y formato CAS", () => {
  assert.equal(mesesEn(normalizar("Experiencia general de dos (02) años")), 24);
  assert.equal(mesesEn(normalizar("experiencia mínima de 6 meses")), 6);
  assert.equal(mesesEn(normalizar("un (01) año y seis (06) meses")), 18);
  assert.equal(mesesEn(normalizar("experiencia en el sector público")), null);
});

test("extraerRequisitos clasifica, conserva el fragmento literal y la página", () => {
  const r = extraerRequisitos([
    {
      texto:
        "• Título profesional en Ingeniería de Sistemas o Informática\n• Colegiado y habilitado\n• Experiencia general de tres (03) años\n• Experiencia específica de un (01) año en el puesto\n• Curso en gestión pública (deseable)\n• Licencia de conducir A-I",
      origen: "pdf",
      documentoUrl: "https://cdn.www.gob.pe/bases.pdf",
      pagina: 3,
    },
  ]);
  const tipos = r.map((x) => x.tipo);
  assert.deepEqual(tipos, ["formacion", "colegiatura", "experiencia_general", "experiencia_especifica", "curso", "licencia"]);
  const form = r[0];
  assert.equal(form.nivel, "titulado");
  assert.ok(form.carreras.includes("ingenieria-de-sistemas-e-informatica"));
  assert.equal(form.pagina, 3);
  assert.equal(form.fragmento, "Título profesional en Ingeniería de Sistemas o Informática");
  assert.equal(r[2].meses, 36);
  assert.equal(r[4].obligatoriedad, "deseable");
});

test("extraerRequisitos: casos reales de bases CAS", () => {
  const r = extraerRequisitos([
    {
      texto: [
        "Tres (03) años de experiencia en el Sector Público y/o Privado",
        "Dos (02) años de experiencia laboral en el sector Público",
        "Experiencia general de 1 año. Experiencia específica de 6 meses en la función o materia",
        "Título profesional en Derecho, colegiado y habilitado",
        "(**) Los requisitos de formación académica deberán sustentarse con documentos",
        "Colegiatura SI NO x",
        "Experiencia General No Aplica",
        "CONOCIMIENTOS",
      ].join("\n"),
      origen: "pdf",
      pagina: 2,
    },
  ]);
  assert.deepEqual(
    r.map((x) => [x.tipo, x.meses]),
    [
      ["experiencia_general", 36],
      ["experiencia_publica", 24],
      ["experiencia_general", 12],
      ["experiencia_especifica", 6],
      ["formacion", null],
      ["colegiatura", null],
    ],
  );
});

test("separa experiencia general y específica escritas en la misma línea", () => {
  const r = extraerRequisitos([
    { texto: "Experiencia: General: dos (02) años en el sector público y/o privado. Específica: un (01) año en la función", origen: "detalle_html" },
  ]);
  assert.deepEqual(r.map((x) => [x.tipo, x.meses]), [["experiencia_general", 24], ["experiencia_especifica", 12]]);
});

test("'soporte técnico' no es un requisito de formación", () => {
  const r = extraerRequisitos([{ texto: "Conocimientos: redes de computadoras y soporte técnico a usuarios", origen: "detalle_html" }]);
  assert.deepEqual(r.map((x) => x.tipo), ["conocimiento"]);
  const t = extraerRequisitos([{ texto: "Título técnico en computación e informática", origen: "detalle_html" }]);
  assert.equal(t[0].tipo, "formacion");
});

test("extraerRequisitos ignora competencias y no inventa requisitos", () => {
  const r = extraerRequisitos([{ texto: "Competencias: Trabajo en equipo, proactividad", origen: "detalle_html" }]);
  assert.equal(r.length, 0);
});

const perfilBase: PerfilMatch = {
  nivel: "titulado",
  carreras: ["ingenieria-de-sistemas-e-informatica"],
  regiones: ["arequipa"],
  modalidades: [],
  sectores: [],
  sueldoMin: 3000,
  experienciaMeses: 48,
  experienciaPublicaMeses: 12,
  colegiado: true,
  habilitado: true,
  habilidades: ["sql", "python"],
  cursos: ["Curso de gestión pública - ENAP"],
  certificaciones: [],
};

function oferta(textoReq: string, extra: Partial<OfertaMatch> = {}): OfertaMatch {
  return {
    nivel: "titulado",
    carreras: [],
    regionSlug: "arequipa",
    modalidad: "presencial",
    sector: "publica",
    sueldo: 3500,
    regimen: "cas",
    requisitos: extraerRequisitos([{ texto: textoReq, origen: "detalle_html" }]),
    ...extra,
  };
}

test("compatibilidad: cumple todo → puntaje alto y explicaciones", () => {
  const r = calcularCompatibilidad(perfilBase, oferta("Título en Ingeniería de Sistemas\nExperiencia general de 2 años\nColegiado y habilitado"));
  assert.equal(r.cumpleObligatorios, true);
  assert.ok(r.puntaje >= 90, String(r.puntaje));
  assert.ok(r.criterios.some((c) => c.mensaje === "Cumples con la carrera solicitada."));
});

test("compatibilidad: incumplir un obligatorio limita el puntaje a 49", () => {
  const r = calcularCompatibilidad(
    { ...perfilBase, colegiado: false, habilitado: false },
    oferta("Título en Ingeniería de Sistemas\nColegiado y habilitado"),
  );
  assert.equal(r.cumpleObligatorios, false);
  assert.ok(r.puntaje <= 49);
  assert.ok(r.criterios.some((c) => c.mensaje === "La convocatoria exige colegiatura habilitada."));
});

test("compatibilidad: experiencia específica y certificación sin evidencia nunca dan 100", () => {
  const r = calcularCompatibilidad(perfilBase, oferta("Título en Ingeniería de Sistemas\nExperiencia específica de 1 año en el puesto\nCertificación ITIL"));
  assert.ok(r.puntaje <= 89);
  assert.ok(r.criterios.some((c) => c.mensaje.startsWith("Tu experiencia específica necesita validación")));
  assert.ok(r.criterios.some((c) => c.mensaje.startsWith("No se encontró evidencia de la certificación requerida")));
});

test("compatibilidad: carrera afín queda por validar (no equivalente)", () => {
  const r = calcularCompatibilidad(
    { ...perfilBase, carreras: ["ciencia-de-datos"] },
    oferta("Título profesional en Ingeniería de Sistemas"),
  );
  const c = r.criterios.find((x) => x.clave === "carrera")!;
  assert.equal(c.estado, "validar");
});

test("compatibilidad: sin requisitos legibles no pasa de 40 aunque coincidan región y sueldo", () => {
  const r = calcularCompatibilidad(perfilBase, { ...oferta("Perfil: 2."), nivel: "sin_requisito" });
  assert.ok(r.puntaje <= 40, String(r.puntaje));
  assert.equal(r.confianza, "baja");
  assert.ok(r.criterios.some((c) => c.clave === "sin_requisitos"));
});

test("análisis de CV: grado, carrera, experiencia sin doble conteo y colegiatura", () => {
  const cv = `Juan Pérez
FORMACIÓN ACADÉMICA
Título profesional de Ingeniero de Sistemas - Universidad Nacional de San Agustín
EXPERIENCIA LABORAL
Analista de sistemas - Municipalidad Provincial de Arequipa
marzo 2020 - febrero 2022
Desarrollador - Empresa XYZ SAC
enero 2021 - diciembre 2022
CURSOS
Curso de gestión pública - ENAP
Colegiado CIP N° 12345, habilitado`;
  const s = analizarCv(cv);
  assert.equal(s.nivel, "titulado");
  assert.ok(s.carreras.includes("ingenieria-de-sistemas-e-informatica"));
  // mar-2020..dic-2022 sin solapar = 34 meses
  assert.equal(s.experienciaMeses, 34);
  assert.equal(s.experienciaPublicaMeses, 24);
  assert.equal(s.colegiado, true);
  assert.equal(s.habilitado, true);
  assert.equal(mesesSinSolapar([{ inicio: 0, fin: 11, linea: "" }, { inicio: 6, fin: 17, linea: "" }]), 18);
});

test("ubigeo: ubica provincia y distrito dentro de la región", () => {
  assert.deepEqual(ubicarEnRegion("CUSCO - CANCHIS - SICUANI", "Cusco"), { provinciaUbigeo: "0806", distritoUbigeo: "080601" });
  assert.equal(ubicarEnRegion("Sede central", "Cusco").provinciaUbigeo, null);
});

test("confiabilidad: detecta pedidos de pago", () => {
  const s = evaluarConfiabilidad({
    titulo: "Asistente",
    resumen: "Para postular realiza un depósito de S/ 50 por Yape",
    requisitos: [],
    funciones: [],
    sueldo: 1500,
    nivel: "secundaria",
    fechaPublicacion: "2026-11-01",
    fechaCierre: "2026-11-10",
    fuenteUrl: "https://ejemplo.com",
    fuente: "json",
    institucionTipo: "privada",
    institucionVerificada: false,
    institucionRuc: null,
  });
  assert.ok(s.some((x) => x.nivel === "alta"));
});
