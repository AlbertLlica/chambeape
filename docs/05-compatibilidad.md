# 5. Motor de compatibilidad CV ↔ convocatoria

> Entregable 10. Código: `packages/core/src/compatibilidad.ts` (motor), `cv.ts` (lectura del CV) y `coincidencias.ts` (cálculo y persistencia). Pruebas: `packages/core/test/motores.test.ts`.

## 5.1 Reglas frente a IA

| | Reglas (elegido para la capa 1) | Embeddings / búsqueda semántica | LLM |
|---|---|---|---|
| Explicable («cumples X, no cumples Y») | ✅ Por construcción | ❌ Un número de similitud | ⚠️ Explica, pero puede inventar |
| Respeta requisitos excluyentes | ✅ Topes duros | ❌ | ⚠️ |
| Costo por cálculo | ~0 | Bajo | Alto con miles de pares usuario × oferta |
| Sinónimos («Contador» ≈ «Ciencias Contables») | Con catálogo de sinónimos | ✅ | ✅ |
| Riesgo legal (decisión automatizada) | Bajo: auditable | Medio | Alto |

**Arquitectura híbrida propuesta:**

1. **Capa 1 (implementada): reglas.** Requisitos obligatorios y deseables, topes y explicaciones con evidencia.
2. **Capa 2 (Fase 3): semántica para ordenar, nunca para aprobar requisitos.** Embeddings multilingües (p. ej. `paraphrase-multilingual-MiniLM` de Sentence Transformers, o un modelo de embeddings vía API) sobre «funciones + conocimientos» frente a «experiencia + habilidades» del perfil, guardados en pgvector. Solo reordena dentro del mismo tramo de puntaje y alimenta las recomendaciones.
3. **Capa 3 (opcional): LLM** para (a) normalizar requisitos en tablas difíciles **con cita literal verificada**, y (b) RAG «pregúntale a las bases» sobre `documentos_archivados.texto_paginas`, respondiendo siempre con página citada. Nunca decide si alguien cumple un requisito.
4. **Fuzzy (RapidFuzz o pg_trgm):** útil para nombres de carreras e instituciones; hoy se cubre con sinónimos y `similarity()`.

La capa 2 se activa solo si una **evaluación con datos etiquetados** (p. ej. 300 pares usuario-oferta revisados a mano) muestra que mejora el ordenamiento. Sin datos, añadirla sería complejidad sin evidencia de mejora.

## 5.2 Algoritmo

Cada criterio da un estado: **cumple** (1) · **validar** (0,5) · **sin evidencia** (0,25) · **no cumple** (0).

| Criterio | Peso | Obligatorio | Regla |
|---|---|---|---|
| Carrera | 25 | Según la convocatoria | Coincidencia exacta = cumple. **Misma familia o área = validar** (afín, no se asume equivalente). Otra = no cumple. |
| Grado académico | 20 | Sí | Se exige el **menor** grado mencionado («bachiller o titulado»). Prácticas para estudiantes y usuario titulado = validar. |
| Experiencia general | 15 | Según texto | Meses del perfil frente a meses del requisito. |
| Experiencia específica | 10 | Según texto | **Siempre «validar»** (depende de la función), salvo que la experiencia total ya sea menor = no cumple. |
| Experiencia en el sector público | 5 | Según texto | Meses. |
| Colegiatura y habilitación | 10 | Según texto | «La convocatoria exige colegiatura habilitada». |
| Cursos, certificaciones, conocimientos, licencias | 6 / 8 / 5 / 8 | Según texto | Evidencia = mayoría de palabras significativas del requisito presentes en un ítem del perfil. Si no, «No se encontró evidencia…». |
| Afinidad | 15 | No | El puesto no pide tu carrera y exige mucho menos estudio = validar. |
| Ubicación, modalidad, sueldo, sector | 10 / 4 / 5 / 3 | **Nunca** | Preferencias. |

**Puntaje** = Σ(peso × crédito) / Σ(pesos evaluables) × 100, con topes:

- Algún obligatorio **no cumple** → máx. **49** y `cumple_obligatorios = false` (nunca aparece como compatible).
- Algún obligatorio por **validar o sin evidencia** → máx. **89** (nunca 100 % sin evidencia).
- **Sin requisitos legibles** → máx. **40** y el aviso «revisa las bases». Con 1–2 requisitos → máx. 80.

Cada criterio guarda la **evidencia** (fragmento, documento y página) para mostrar «según la convocatoria: …».

## 5.3 CV

- PDF (`unpdf`) o DOCX (`mammoth`), máx. 5 MB. **Exige consentimiento expreso**. No se guarda el archivo, solo el texto (borrable) y su sha256.
- Sugerencias: grado (sección de formación), carreras, experiencia total y pública (rangos de fechas **sin doble conteo** de periodos superpuestos; la entidad pública se busca en la línea de fechas y la anterior), colegiatura y habilitación, cursos, certificaciones y herramientas.
- El usuario **marca una por una** las sugerencias correctas antes de aplicarlas. Nada se aplica solo.

## 5.4 Recomendación (Job Recommendation Engine)

`recalcularCoincidencias` preselecciona en SQL (regiones del perfil, «nacional» o remoto; carreras de la misma área o sin carrera), evalúa hasta 600 candidatas y guarda el resultado en `coincidencias`. Se recalcula al cambiar el perfil, si el cálculo tiene más de 6 h, y cada madrugada para todos los perfiles. «Mis oportunidades» ordena por puntaje y luego por cierre.

## 5.5 Ejemplo real (prueba de punta a punta, nov-2026)

Perfil: ingeniera de sistemas titulada, colegiada y habilitada, 7,5 años de experiencia (3 en el sector público), Arequipa/Lima, desde S/ 3 000.

```
91 %  Analista de Service Desk – Poder Judicial – S/ 3,000 – cierra en 2 días
  ✅ Cumples con la carrera solicitada.
  ✅ Cumples con el grado académico solicitado.
  ⚪ No se encontró evidencia de la certificación requerida (deseable).   ← «curso de ITIL»
  ✅ La ubicación coincide con tus preferencias.
  ✅ La remuneración cumple tu expectativa.
```
