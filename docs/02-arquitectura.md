# 2. Stack tecnológico y arquitectura

> Entregables 3, 4 y 5.

## 2.1 Decisión principal: TypeScript en lugar de Python

El prompt sugiere Python, FastAPI, Scrapy, Celery y Redis. El proyecto **ya existía** en TypeScript (Next.js 16, Drizzle, `node-cron`) y estaba en producción con datos reales. Evaluamos:

| Criterio | Reescribir en Python | Extender TypeScript (elegido) |
|---|---|---|
| Tiempo hasta el valor | Semanas rehaciendo lo que ya funciona | Inmediato |
| Un solo lenguaje y modelo de datos | No (API en Python + front en TS = dos esquemas) | Sí: `packages/core` lo comparten web y worker |
| Scraping del alcance actual | Scrapy brilla con cientos de dominios | `fetch` + parsers cubren 3 fuentes y adaptadores simples |
| PDF | PyMuPDF y pdfplumber son superiores con tablas | `unpdf` (pdf.js) basta para PDF con texto. Las **tablas** son la debilidad conocida (ver §4) |
| OCR | Tesseract nativo | Mejor como **microservicio** aparte (ver abajo) |
| RAM (droplet compartido) | +1 proceso Python + Redis + Celery | Web 512 MB + worker 256 MB + Postgres 384 MB |

**Cuándo sí incorporar Python:** como microservicio `extractor-pdf` (PyMuPDF + pdfplumber + Tesseract/ocrmypdf) en cuanto (a) los PDF escaneados superen ~10 %, o (b) haga falta leer tablas complejas. Hoy son 4 de 44 PDF archivados (9 %). El worker le enviaría el PDF por HTTP y guardaría el resultado en `documentos_archivados.texto_paginas`; nada más cambia.

## 2.2 Comparativa tecnológica (qué se usa y por qué)

| Necesidad | Opciones evaluadas | Elección | Motivo |
|---|---|---|---|
| Backend y API | FastAPI · Next.js (Route Handlers y Server Actions) | **Next.js 16** | Una sola app con SSR/ISR para SEO; Server Actions para formularios sin API aparte. |
| ORM | SQLAlchemy · Drizzle | **Drizzle** | Tipado de punta a punta y migraciones SQL legibles. |
| Validación | Pydantic · Zod | **Zod** | Esquema común `ConvocatoriaEntrada` para todos los adaptadores. |
| HTML estático | BeautifulSoup · lxml · selectolax · regex/DOM ligero | `fetch` + parsers propios | Las fuentes son pocas y estables; detienen la corrida si cambia el formato. |
| Navegador automatizado | Playwright | **No se usa** | Ninguna fuente actual lo necesita. Solo se usaría donde esté permitido; nunca para saltar protecciones. |
| PDF | PyMuPDF · pdfplumber · pdf.js | **unpdf (pdf.js)** | Texto por página. Ver la limitación con tablas en §4. |
| OCR | Tesseract · OCR en la nube | **Pendiente** (Fase 3) | Los PDF escaneados se marcan con `escaneado = true` para procesarlos después. |
| Colas | Celery + Redis · RabbitMQ · `node-cron` | **`node-cron`** + tabla `ejecuciones` | Con un worker, una cola es complejidad sin beneficio. Migrar a BullMQ/Redis cuando haya más de un worker. |
| Base de datos | PostgreSQL + pg_trgm + pgvector | **PostgreSQL 17 + pg_trgm** | `tsvector` en español + índice trigram para `ILIKE` y deduplicación (`similarity()`). pgvector en Fase 3 (ver §5). |
| IA / LLM | LangChain, LlamaIndex, LLM vía API | **Reglas explicables primero** | Ver `05-compatibilidad.md`. LangChain/LlamaIndex no aportan valor para este alcance. |
| Frontend | Next.js + React + TS + Tailwind | **Igual** | — |
| Gráficos | ECharts · SVG propio | **SVG/HTML renderizado en el servidor** | Sin ~300 KB de JS, compatible con ISR y caché de Cloudflare. ECharts tiene sentido para paneles interactivos (zoom, filtros cruzados) en Fase 4. |
| Notificaciones | Correo · Telegram · WhatsApp Business · Web Push | **Brevo (correo) + Telegram Bot API** | Gratis o casi. WhatsApp cobra por conversación y exige plantillas aprobadas: Fase 4. |
| Infraestructura | Docker, Compose, VPS, R2, Sentry, Prometheus/Grafana | Docker Compose + Caddy/Nginx + Cloudflare | Sentry y Prometheus se suman al pasar de un droplet (ver costos). |

## 2.3 Arquitectura general

```mermaid
flowchart LR
  subgraph Fuentes
    S[Talento Perú<br/>HTML]:::pub
    G[gob.pe<br/>JSON + PDF]:::pub
    B[Get on Board<br/>API pública]:::priv
    J[Feeds JSON<br/>autorizados]:::priv
    A[Admin / empresas]:::priv
  end
  subgraph Worker["Worker (node-cron)"]
    AD[Adaptadores<br/>fuentes/*] --> N[Normalizador<br/>ConvocatoriaEntrada + Zod]
    N --> I[Ingesta<br/>dedupe · ubigeo · carreras]
    I --> R[Extractor de requisitos<br/>con evidencia]
    I --> C[Detector de cambios]
    PDF[Archivo PDF<br/>texto por página] --> R
    M[Motor de compatibilidad] --> AL[Alertas<br/>correo · Telegram]
  end
  S & G & B & J --> AD
  G --> PDF
  A --> N
  I --> DB[(PostgreSQL<br/>pg_trgm)]
  R --> DB
  C --> DB
  DB --> M
  DB --> W[Next.js<br/>buscador · fichas · perfil<br/>mis oportunidades · estadísticas]
  W --> CF[Cloudflare<br/>caché ISR]
  classDef pub fill:#ccfbf1,stroke:#0f766e
  classDef priv fill:#ffedd5,stroke:#ea580c
```

Estructura (equivale a `job_sources/` del prompt):

```
apps/worker/src/fuentes/       adaptadores (uno por fuente)
  servir.ts  gobpe.ts  getonbrd.ts  index.ts (feeds JSON)  texto-html.ts (parsers)
packages/core/src/
  ingesta.ts         normalizador + validador (Zod) + dedupe + cambios
  requisitos.ts      parser de requisitos con evidencia
  documentos.ts      archivo de PDF
  ubigeo.ts          normalizador geográfico
  compatibilidad.ts  motor de matching
  confiabilidad.ts   detección de publicaciones sospechosas
  coincidencias.ts   cálculo y persistencia de matches
  cv.ts              lectura de CV
  telegram.ts  email.ts
```

## 2.4 Flujos

**Ingesta de una convocatoria**

```mermaid
sequenceDiagram
  participant F as Fuente
  participant A as Adaptador
  participant I as Ingesta
  participant DB as PostgreSQL
  A->>F: lista (pausa entre peticiones; se detiene ante un bloqueo)
  A->>DB: ¿idExterno ya existe?
  alt nueva o refresco semanal
    A->>F: detalle / PDF
    A->>DB: archivar PDF (sha256, texto por página)
    A->>I: ConvocatoriaEntrada (+ segmentos con página)
    I->>DB: ¿misma entidad + N.° de proceso, o título similar (pg_trgm)?
    alt duplicada
      I->>DB: agregar fuente/documentos a la existente
    else
      I->>DB: upsert + ubigeo + carreras + requisitos con evidencia
      I->>DB: registrar diferencias en "cambios"
    end
  end
```

**Usuario:** entra con enlace mágico → completa el perfil o sube su CV (con consentimiento) → confirma las sugerencias → `recalcularCoincidencias` → «Mis oportunidades» → guarda o marca el estado de su postulación → recibe alertas (avanzadas, 3 veces al día) y el aviso urgente cuando una convocatoria guardada cierra en ≤ 2 días.

## 2.5 Tareas programadas (America/Lima)

| Tarea | Horario | Qué hace |
|---|---|---|
| `servir` | cada 2 h, 6:20–22:20 | Incremental de Talento Perú |
| `servir-completo` | domingo 2:30 | Recorrido completo y refresco: detecta cambios |
| `gobpe` | cada hora, :45 | Publicaciones nuevas + **comunicados y fe de erratas** como cambios |
| `getonbrd` | 5:10, 11:10, 17:10, 23:10 | Ofertas privadas de Perú; cierra las que ya no aparecen |
| `vencer` | 0:05 | Cierra las vencidas |
| `coincidencias` | 5:30 | Recalcula la compatibilidad de todos los perfiles |
| `alertas` | 7:00 | Alertas simples (suscriptores sin cuenta) |
| `alertas-usuarios` | 7:05, 13:05, 19:05 | Alertas avanzadas con compatibilidad mínima |
| `cierres` | 8:00 | Urgentes: guardadas que cierran en ≤ 2 días |
| `limpieza` | lunes 3:15 | Retención: cuentas inactivas 24 meses, sesiones y enlaces vencidos |
| `telegram` | cada 2 min (si hay token) | Vincula chats con `/start <código>` |

Cada corrida queda en la tabla `ejecuciones` (panel `/admin/fuentes`).
