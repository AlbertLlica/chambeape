# 4. Motor de extracción y procesamiento de PDF

> Entregables 8 y 9.

## 4.1 Principios

1. **Prioridad de acceso:** API oficial > JSON público > HTML estático > PDF. Navegador automatizado solo si es imprescindible **y** está permitido (hoy: ninguno).
2. **Buena conducta:** una petición a la vez, pausa configurable (`SERVIR_PAUSA_MS`, `GOBPE_PAUSA_MS`, `GETONBRD_PAUSA_MS`), User-Agent con contacto, respeto de `robots.txt`. Ante HTTP 403/429/5xx, un desafío o un cambio de formato, la corrida **se detiene** y queda registrada (`ejecuciones.estado = 'detenido'`).
3. **Esquema común:** cada adaptador produce `ConvocatoriaEntrada` (Zod). La ingesta no conoce las fuentes.
4. **Nunca inventar:** si un dato no se lee con seguridad, queda `NULL` («No especificado»).

## 4.2 Datos extraídos por fuente

| Campo pedido | Talento Perú | gob.pe (+ PDF) | Get on Board |
|---|---|---|---|
| Entidad, puesto, N.° de convocatoria | ✅ | ✅ (título y bases) | ✅ empresa y título |
| Código de plaza / aviso | ✅ N.° de aviso SERVIR | N.° de proceso | id de la oferta |
| Vacantes | ✅ | Si figura en el título | — |
| Carrera, carreras aceptadas, grado | ✅ (detalle) | ✅ (perfil del puesto en el PDF, con página) | Si se menciona |
| Experiencia general / específica / sector público | ✅ con meses | ✅ con meses y página | Si se menciona |
| Cursos, especializaciones, certificaciones | ✅ | ✅ | ✅ |
| Colegiatura y habilitación | ✅ | ✅ | — |
| Remuneración | ✅ | ✅ (bases) | Rango como texto (moneda no indicada por la API) |
| Ubicación (dpto./prov./distrito) | ✅ → ubigeo | ✅ lugar de prestación, título, entidad o sede | Ciudad |
| Régimen / tipo de contrato | ✅ | Inferido del texto | Privado |
| Publicación, cierre, cronograma | ✅ | ✅ cronograma de las bases | Publicación (cierre = cuando desaparece de la API) |
| Bases y anexos | Enlace a la web de la entidad | ✅ todos los adjuntos | — |
| Documentos solicitados, modalidad de presentación | ⚠️ No estructurado (texto) | ⚠️ No estructurado | — |

## 4.3 Procesamiento de PDF

```mermaid
flowchart TD
  D[Descarga ≤ 12 MB] --> H{sha256 igual al archivado?}
  H -- sí --> T[Reusa texto por página]
  H -- no --> X[unpdf: texto por página] --> E{¿Tiene texto?}
  E -- no --> O[escaneado=true → cola de OCR]
  E -- sí --> A[(documentos_archivados<br/>archivo + texto por página)]
  A --> P[seccionPerfil: solo desde el encabezado<br/>«Perfil del puesto / Requisitos mínimos»]
  P --> U[unirLineasPdf: une líneas cortadas]
  U --> F[fragmentos → filtros noEsRequisito → clasificar]
  F --> R[(requisitos con documento_url + página + fragmento)]
  H -- cambió --> C[(cambios: «documentos»)]
```

- **Conservar el original:** `documentos_archivados` guarda el sha256, la ruta en el almacén (`ALMACEN_DIR`, por defecto `.data/documentos`) y el texto por página. Si la entidad reemplaza las bases (misma URL, otro sha256), se detecta el cambio.
- **Trazabilidad:** cada requisito guarda `origen`, `documento_url`, `pagina` y el **fragmento literal**. La ficha muestra «bases PDF, pág. N» con enlace `#page=N`.
- **Sin IA generativa en la extracción:** las reglas no pueden «alucinar». Si en el futuro se usa un LLM para tablas difíciles, debe devolver la **cita textual** y validarse que esa cita exista en el texto de la página. Si no existe, se descarta.

### Calidad medida (muestra de noviembre de 2026)

- 3 033 convocatorias reprocesadas, 2 956 con requisitos estructurados (97 %).
- En una muestra aleatoria de 30 requisitos de PDF quedaban errores sobre todo en **PDF con tablas** (celdas cortadas: «Carrera Profesional Universitaria de»). Los filtros eliminan rótulos, casillas «SI/NO», citas de normas, notas al pie e instrucciones de acreditación.
- **Limitación conocida:** pdf.js no reconstruye tablas. La solución prevista es el microservicio Python (pdfplumber para tablas, ocrmypdf/Tesseract para escaneados) descrito en `02-arquitectura.md`.

## 4.4 Detección de cambios (Change Detection Engine)

- En cada upsert se comparan `titulo, sueldo, vacantes, fechaCierre, estado, etapas, requisitos, documentos, modalidad, regionId` y cada diferencia se guarda en `cambios` (antes → después).
- gob.pe: los avisos de **fe de erratas, comunicado, prórroga, ampliación, postergación, suspensión, cancelación, rectificación y nuevo cronograma** ya no se descartan: se enlazan a la convocatoria (misma entidad + N.° de proceso) como `campo = 'comunicado'`, con su URL.
- El repaso semanal completo de Talento Perú vuelve a leer todos los detalles para detectar correcciones.
- La ficha muestra «Cambios y comunicados». Pendiente: avisar a quienes guardaron la convocatoria cuando cambie su cronograma (hoy solo reciben el aviso de cierre).

## 4.5 Reprocesar sin descargar

`pnpm db:reprocesar` vuelve a extraer requisitos, carreras y ubigeo de todas las convocatorias desde las líneas guardadas y los PDF archivados. Úsalo tras mejorar los extractores.

## 4.6 Clasificación (Job Classification Engine)

- **Carreras:** taxonomía de 55 carreras en 9 áreas, con especialidades (`padre`) y sinónimos normalizados, incluidas las formas femeninas («ingeniera», «licenciada»). Las carreras de una misma área se consideran **afines, no equivalentes**.
- **Nivel:** secundaria < técnico < estudiante < egresado < bachiller < titulado < maestría.
- **Régimen:** CAS, 276, 728, prácticas, privado.
- **Ubicación:** departamento por alias y provincias; provincia y distrito por ubigeo INEI (2 820 de 2 887 vigentes con provincia).
