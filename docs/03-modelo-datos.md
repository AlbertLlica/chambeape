# 3. Modelo de datos (PostgreSQL)

> Entregables 6 y 7. Fuente de verdad: `packages/core/src/schema.ts`. Migraciones: `packages/core/drizzle/`.

## 3.1 Correspondencia con las entidades pedidas

| Pedido | Tabla | Nota |
|---|---|---|
| JobSources | `convocatorias.fuente` + `ejecuciones.tarea` | Las fuentes son código (adaptadores), no datos editables. |
| Publicación original | `documentos_archivados` + `convocatorias.fuente_url` / `documentos` | El PDF original se guarda con su sha256. |
| JobOffers (oferta normalizada) | `convocatorias` | Una fila por **proceso o plaza** publicada. |
| Plaza / vacante | `convocatorias.vacantes` + `codigo_proceso` | Las convocatorias multiplaza comparten las bases (mismo `documento_url`). |
| Organizations (entidad contratante) | `instituciones` (`tipo` pública/privada, `ruc`, `verificada`) | |
| JobRequirements | `requisitos` | Con evidencia: `origen`, `documento_url`, `pagina`, `fragmento`. |
| JobDocuments | `documentos_archivados` | Texto por página para citar y detectar cambios. |
| JobDeadlines | `convocatorias.fecha_cierre` + `etapas` (jsonb) | El cronograma completo está en `etapas`. |
| JobChangeHistory | `cambios` | Campo, antes, después, origen; también comunicados y fe de erratas. |
| SalaryHistory | `cambios` (campo `sueldo`) + agregados sobre `convocatorias` | Las medianas se calculan con `percentile_cont` (ver §3.5). |
| ScrapingJobs / ScrapingLogs | `ejecuciones` | Estado, resumen jsonb y error. |
| Users / UserProfiles | `usuarios`, `perfiles` | |
| UserCVs | `cvs` | **Solo texto y huella**: el archivo no se guarda. |
| Education / ProfessionalExperience / Certifications / cursos | `perfil_items` (`tipo`) | Una tabla con un tipo: el mismo formulario y la misma lógica. |
| Skills | `perfiles.habilidades` (text[]) | Lista normalizada. |
| Careers / Specializations | `carreras` (`area`, `padre_id`) | Taxonomía área → carrera → especialidad. |
| Locations | `regiones`, `provincias`, `distritos` (ubigeo INEI) | |
| JobMatches | `coincidencias` | Puntaje, cumple obligatorios, detalle jsonb con explicaciones. |
| SavedJobs + ApplicationTracking | `seguimientos` (`estado`) | guardada → postulada → en evaluación → entrevista → seleccionada / descartada. |
| JobAlerts | `alertas` (usuarios) + `suscriptores` (sin cuenta) | |
| Sesiones | `accesos` (enlace mágico), `sesiones` | Solo se guardan hashes. |

## 3.2 Diagrama entidad-relación

```mermaid
erDiagram
  regiones ||--o{ provincias : tiene
  provincias ||--o{ distritos : tiene
  regiones ||--o{ convocatorias : ubica
  provincias |o--o{ convocatorias : ubica
  distritos |o--o{ convocatorias : ubica
  instituciones ||--o{ convocatorias : publica
  regiones |o--o{ instituciones : sede
  convocatorias ||--o{ convocatoria_carreras : pide
  carreras ||--o{ convocatoria_carreras : ""
  carreras |o--o{ carreras : "especialidad de"
  convocatorias ||--o{ requisitos : exige
  convocatorias ||--o{ cambios : historial
  documentos_archivados ||..o{ requisitos : "evidencia (documento_url)"
  usuarios ||--o| perfiles : tiene
  usuarios ||--o{ perfil_items : registra
  usuarios ||--o| cvs : sube
  usuarios ||--o{ sesiones : abre
  usuarios ||--o{ alertas : configura
  usuarios ||--o{ coincidencias : obtiene
  convocatorias ||--o{ coincidencias : ""
  usuarios ||--o{ seguimientos : sigue
  convocatorias ||--o{ seguimientos : ""
  carreras |o--o{ perfil_items : ""
  convocatorias {
    serial id PK
    text slug UK
    text fuente_hash UK "dedupe por idExterno o url+título+entidad"
    int institucion_id FK
    int region_id FK
    int provincia_id FK
    int distrito_id FK
    enum regimen "cas d276 d728 practicas privado otro"
    enum nivel
    enum modalidad
    int sueldo "S/ mensual; NULL = no especificado"
    date fecha_publicacion
    date fecha_cierre
    jsonb etapas
    text fuente
    tsvector search "GENERATED, spanish"
  }
  requisitos {
    serial id PK
    int convocatoria_id FK
    enum tipo
    enum obligatoriedad
    int meses
    enum nivel
    int_array carrera_ids
    text origen "detalle_html pdf manual"
    text documento_url
    int pagina
    text fragmento "cita literal"
  }
  coincidencias {
    int usuario_id PK
    int convocatoria_id PK
    int puntaje "0-100"
    bool cumple_obligatorios
    jsonb detalle "criterios con explicación y evidencia"
  }
```

Cardinalidades: una convocatoria tiene N requisitos, N cambios y N carreras (N:M). Un usuario tiene 0..1 perfil, 0..1 CV, N ítems, N alertas, N coincidencias y N seguimientos. Todo lo del usuario se borra **en cascada** al eliminar la cuenta.

## 3.3 Índices

| Índice | Uso |
|---|---|
| `conv_search_idx` GIN (`search` tsvector) | Búsqueda de palabras completas en español |
| `conv_busqueda_trgm_idx` GIN (`busqueda gin_trgm_ops`) | `ILIKE '%texto%'`, tolerancia a errores y `similarity()` |
| `conv_estado_cierre_idx` (estado, fecha_cierre) | Vigentes y «cierran pronto» |
| `conv_region_idx`, `conv_provincia_idx`, `cc_carrera_idx` | Filtros |
| `conv_fuente_idx` (fuente, estado) | Cierre de ofertas privadas que desaparecen |
| `req_conv_idx`, `cambio_conv_idx` | Ficha |
| `coin_puntaje_idx` (usuario, puntaje) | «Mis oportunidades» |

## 3.4 Estrategia de deduplicación (Duplicate Detection Engine)

1. **Misma fuente:** `fuente_hash` = sha1 del `idExterno` estable (p. ej. `gobpe:12345`) o de URL + título + entidad. El upsert es idempotente.
2. **Talento Perú ↔ gob.pe:** misma entidad (`mismaInstitucion`, solapamiento de palabras ≥ 80 %) + mismo **N.° y año de proceso** + mismo tipo (prácticas o no). La segunda fuente **enlaza** sus documentos a la fila existente en lugar de crear otra.
3. **Entre portales privados:** misma entidad + misma región + `similarity(titulo) ≥ 0,75` (pg_trgm) + publicada en los últimos 45 días (`buscarSimilar`).
4. Las URLs ya vistas (como fuente o documento) no se vuelven a descargar.

## 3.5 Consultas SQL de referencia

```sql
-- Búsqueda por texto + carrera + departamento + sueldo (lo que hace /trabajos)
SELECT c.titulo, i.nombre, r.nombre AS region, c.sueldo, c.fecha_cierre
FROM convocatorias c
JOIN instituciones i ON i.id = c.institucion_id
JOIN regiones r ON r.id = c.region_id
WHERE c.estado = 'publicada' AND (c.fecha_cierre IS NULL OR c.fecha_cierre >= current_date)
  AND (c.search @@ plainto_tsquery('spanish', 'analista sistemas') OR c.busqueda ILIKE '%analista sistemas%')
  AND r.slug = 'arequipa'
  AND c.sueldo >= 3000
  AND EXISTS (SELECT 1 FROM convocatoria_carreras cc JOIN carreras k ON k.id = cc.carrera_id
              WHERE cc.convocatoria_id = c.id AND k.slug = 'ingenieria-de-sistemas-e-informatica')
ORDER BY c.fecha_cierre ASC NULLS LAST
LIMIT 20;

-- Por provincia (ubigeo)
SELECT c.titulo FROM convocatorias c JOIN provincias p ON p.id = c.provincia_id
WHERE p.ubigeo = '0806' AND c.estado = 'publicada';

-- Oportunidades compatibles de un usuario (lo que muestra /mis-oportunidades)
SELECT c.titulo, m.puntaje, m.detalle
FROM coincidencias m JOIN convocatorias c ON c.id = m.convocatoria_id
WHERE m.usuario_id = $1 AND m.cumple_obligatorios
  AND c.estado = 'publicada' AND (c.fecha_cierre IS NULL OR c.fecha_cierre >= current_date)
ORDER BY m.puntaje DESC, c.fecha_cierre ASC NULLS LAST;

-- Requisitos con su evidencia
SELECT tipo, obligatoriedad, fragmento, documento_url, pagina FROM requisitos WHERE convocatoria_id = $1;

-- Sueldo mediano por carrera (últimos 90 días, n ≥ 5)
SELECT k.nombre, percentile_cont(0.5) WITHIN GROUP (ORDER BY c.sueldo)::int AS mediana, count(*)
FROM convocatoria_carreras cc JOIN carreras k ON k.id = cc.carrera_id JOIN convocatorias c ON c.id = cc.convocatoria_id
WHERE c.fecha_publicacion >= current_date - 90 AND c.sueldo IS NOT NULL
GROUP BY k.id HAVING count(*) >= 5 ORDER BY mediana DESC;

-- Posibles duplicados entre portales
SELECT a.id, b.id, similarity(a.titulo, b.titulo)
FROM convocatorias a JOIN convocatorias b ON a.institucion_id = b.institucion_id AND a.id < b.id
WHERE a.fuente <> b.fuente AND similarity(a.titulo, b.titulo) > 0.75;
```

## 3.6 pg_trgm y pgvector

- **pg_trgm: activo.** Viene en la imagen oficial `postgres:17-alpine` y en PGlite (`@electric-sql/pglite/contrib/pg_trgm`). La migración `0001` lo crea.
- **pgvector: no por ahora.** La imagen `postgres:17-alpine` no lo incluye: habría que cambiar a `pgvector/pgvector:pg17`. Se activará en la Fase 3 si la búsqueda semántica supera a las reglas en una evaluación con datos etiquetados (ver `05-compatibilidad.md`).
