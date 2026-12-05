# 9. Roadmap

> Entregable 15. Estado al 4 de noviembre de 2026. Esfuerzo en semanas-persona (1 desarrollador full stack).

| Fase | Entregable | Estado | Dependencias | Complejidad |
|---|---|---|---|---|
| **1. MVP** | Talento Perú | ✅ | — | Media |
| | Fuente privada autorizada (Get on Board) | ✅ | — | Baja |
| | Buscador y filtros (carrera, departamento, provincia, sector, modalidad, sueldo, fecha) | ✅ | Ubigeo | Baja |
| | BD centralizada + pg_trgm | ✅ | — | Baja |
| | Procesamiento inicial de PDF (archivo + texto por página) | ✅ | — | Media |
| **2. Inteligencia** | Requisitos estructurados con evidencia | ✅ (falta: tablas) | PDF | Alta |
| | Matching con CV (reglas) + explicaciones | ✅ | Requisitos | Alta |
| | Clasificación (taxonomía v2, ubigeo) | ✅ | — | Media |
| | Duplicados (entre fuentes + similitud trigram) | ✅ | pg_trgm | Media |
| | Seguimiento de fechas y alertas urgentes | ✅ | Cuentas | Baja |
| | Alertas avanzadas (correo y Telegram) | ✅ | Matching | Media |
| | Cambios y comunicados | ✅ | — | Media |
| **3. Expansión** (6–10 sem) | Microservicio Python: tablas (pdfplumber) + OCR (ocrmypdf/Tesseract) | ⏳ | — | Alta |
| | Adaptadores ATS y JSON-LD de empresas que lo autoricen | ⏳ | Acuerdos | Media |
| | Convenio o feed con el MTPE (Empleos Perú) y datos abiertos de SERVIR | ⏳ | Gestión institucional | Baja técnica |
| | Mapeo de carreras al Clasificador INEI 2022 (`carreras.codigo_inei`) | ⏳ | — | Media |
| | Capa semántica (pgvector) **si mejora con datos etiquetados** | ⏳ | Dataset de evaluación | Alta |
| | Aviso a los usuarios cuando cambia el cronograma de una guardada | ⏳ | — | Baja |
| | Estadísticas: salarios por región y experiencia, series históricas | ⏳ | Más historia | Baja |
| **4. SaaS** (8–12 sem) | Planes y suscripciones (Culqi / Mercado Pago) | ⏳ | Inscripción del banco de datos | Media |
| | Cuentas de empresa con RUC verificado y publicación directa | ⏳ | — | Media |
| | Web Push y WhatsApp | ⏳ | — | Media |
| | Panel admin: moderación, calidad de extracción, revisión humana de requisitos | ⏳ | — | Media |
| | Observabilidad (Sentry, Prometheus/Grafana) y colas (BullMQ) al tener más de un nodo | ⏳ | Escala | Media |

**Prioridad siguiente:** (1) inscribir el banco de datos y revisar la política con un abogado antes de abrir las cuentas al público; (2) microservicio de tablas y OCR, que es lo que más limita la calidad de los requisitos; (3) más fuentes privadas por vías autorizadas.
