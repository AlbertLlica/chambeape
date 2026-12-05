# 1. Fuentes de empleo en Perú y matriz de viabilidad

> Entregables 1 y 2. Verificado en noviembre de 2026. Las condiciones de cada portal cambian:
> revisa sus términos antes de activar una integración nueva.
> Regla de oro del proyecto: **no se evade ningún CAPTCHA, inicio de sesión, bloqueo ni límite**,
> y no se extraen portales privados cuyos términos lo prohíben.

## 1.1 Sector público

| Fuente | URL | Qué publica | API / feed | Cómo la integramos | PDF | Sueldo | Fechas |
|---|---|---|---|---|---|---|---|
| **Talento Perú (SERVIR)** | https://app.servir.gob.pe/DifusionOfertasExterno/ | Fuente central del Estado: CAS (D. Leg. 1057), 276, 728 y prácticas (D. Leg. 1401). Las entidades **deben** registrar ahí sus ofertas ([SERVIR](https://www.gob.pe/institucion/servir/campa%C3%B1as/4782-talento-peru)). | No hay API pública ni dataset en datosabiertos.gob.pe (búsqueda sin resultados, nov-2026). | Adaptador `apps/worker/src/fuentes/servir.ts`: lista y detalle HTML (JSF/PrimeFaces). Una petición a la vez, pausa de 1,5 s, User-Agent identificable y **detención automática** ante bloqueo o desafío. El CAPTCHA solo protege la descarga en Word, que no se usa. | El detalle enlaza a las bases en la web de la entidad. | Sí (remuneración o subvención). | Difusión y cronograma (prácticas). |
| **gob.pe (Plataforma Digital Única)** | https://www.gob.pe/busquedas | Publicaciones de cada entidad (bases, comunicados, fe de erratas, resultados), con URL propia. | `busquedas.json` es la búsqueda pública que usa el propio sitio. No es una API documentada. | `fuentes/gobpe.ts`: solo la **primera página** de cada término, porque `robots.txt` prohíbe paginar con `sheet=`. Lee y **archiva el PDF** de las bases. | Sí: bases, anexos y comunicados. | En las bases. | En el cronograma de las bases. |
| Portales de ministerios, gobiernos regionales, municipalidades, universidades, hospitales, UGEL, Poder Judicial, Ministerio Público, SUNAT, SUNAFIL, EsSalud y reguladores | Cada entidad | La misma convocatoria que en Talento Perú, a veces con más detalle. | Casi nunca. | La mayoría ya llega por Talento Perú y gob.pe. Para portales propios: un adaptador por entidad en `fuentes/` (patrón `Fuente`) o un **feed JSON** (`FUENTES_JSON`), solo si sus términos lo permiten. | Sí. | Sí. | Sí. |
| MTPE – Empleos Perú | https://www.gob.pe/23475-buscar-trabajo-en-el-portal-empleos-peru | Bolsa de empleo pública (sobre todo privado). | No encontramos API ni feed públicos. | **Solicitar convenio o feed** al MTPE. No se extrae. | — | Variable. | Variable. |
| Datos abiertos | https://www.datosabiertos.gob.pe | Catálogo nacional de datos. | Sí (CKAN), pero sin dataset de convocatorias. | Pedir a SERVIR que publique Talento Perú como dato abierto (solicitud de acceso a la información pública, Ley 27806). | — | — | — |

**Talento Perú como fuente central.** Desde la obligación de registro, casi todas las convocatorias CAS, 276, 728 y de prácticas pasan por ahí. Limitación: el detalle depende de la sesión (no hay URL por aviso). Por eso se complementa con gob.pe, que sí tiene URL y PDF, y ambas se **fusionan** por entidad + N.° de proceso (`buscarDuplicados`).

## 1.2 Sector privado

| Plataforma | API pública | Restricciones | Datos | Viabilidad y estrategia |
|---|---|---|---|---|
| **Get on Board** (getonbrd.com) | **Sí**, pública y documentada ([ayuda](https://www.getonbrd.com/help/que-puedo-hacer-con-la-api-de-get-on-board), [referencia](https://www.getonbrd.com/api-doc.html)). Permite "mostrar empleos publicados en otro sitio". | `robots.txt`: `Content-Signal: search=yes, ai-train=no`. Se indexa para búsqueda y **nunca** se usa para entrenar modelos. | Título, empresa, ciudad, modalidad, seniority, requisitos, deseables, rango salarial (la API no indica la moneda), fecha. | ✅ **Integrada** (`fuentes/getonbrd.ts`). Es la fuente privada autorizada del MVP. Solo tecnología, y el volumen en Perú es bajo (~30 ofertas). |
| LinkedIn Jobs | Job Posting API solo para **socios aprobados** (Talent Solutions). No sirve para leer el índice ([LinkedIn Job Credits Partner Program](https://developer.linkedin.com/docs/v1/job-posting/linkedin-job-credits-partner-program)). | Prohíbe el *scraping*. | — | ❌ Sin vía de lectura. Solo serviría para *publicar* ofertas como socio. |
| Indeed | La Publisher API pública fue retirada; las APIs actuales (Job Sync, Disposition Sync) son para empleadores y ATS, no para buscar ([resumen de terceros](https://100hires.com/indeed-api.html)). | Términos contra la extracción automatizada. | — | ❌ Solo con un acuerdo comercial. |
| Bumeran / Laborum (Jobint) | No encontramos API pública. | Términos de uso del portal. | — | ⚠️ Solo con un **acuerdo comercial o feed XML de socio**. Laborum se presenta como marca vinculada a Bumeran ([JobboardFinder](https://jobboardfinder.com/jobboard-laborumcl-chile)). |
| Aptitus | Adquirida por Navent el 10/12/2019 según [CB Insights](https://www.cbinsights.com/company/aptitus). No encontramos un aviso de cierre ni operación actual verificable. | — | — | ⚠️ Vigencia no confirmada: tratar como inexistente hasta verificarla. |
| Computrabajo | No encontramos API pública. | Condiciones legales del sitio (responsable: DGNET LTD.). No pudimos leer una cláusula explícita sobre robots. | — | ⚠️ Solo con acuerdo o feed. |
| HiringRoom y otros ATS (Workable, Lever, Greenhouse…) | Muchos ATS exponen **páginas o feeds públicos de empleo por empresa**, pensados para difusión. | Varía por empresa. | Completos. | ✅ **Siguiente paso recomendado**: un adaptador por ATS para empresas que **autoricen** su feed. |
| Portales de empresas y consultoras | Variable (RSS, JSON-LD `JobPosting`). | Términos de cada sitio. | Variable. | ✅ Si la empresa publica `JobPosting` en JSON-LD y su `robots.txt` lo permite, o mediante convenio. |
| Bolsas universitarias | Generalmente sin API. | Suelen requerir cuenta. | — | Convenios con universidades: publicación directa en el admin o en un feed. |

**Por qué no hay más privados en el MVP.** Las tres bolsas privadas más grandes de Perú (Bumeran, Computrabajo e Indeed) no ofrecen una vía autorizada de lectura. Lo responsable es: (1) Get on Board ya integrada; (2) feeds de ATS y empresas que lo autoricen; (3) **publicación directa** de empresas con RUC verificado (el campo `instituciones.ruc/verificada` ya existe); (4) negociar feeds con Bumeran y Computrabajo cuando haya tráfico que ofrecer.

## 1.3 Matriz de viabilidad (resumen)

| Fuente | Legal | Técnica | Valor | Estado |
|---|---|---|---|---|
| Talento Perú | Alta (información pública obligatoria) | Media (HTML con sesión; frágil ante cambios) | Muy alto | ✅ En producción |
| gob.pe | Alta (respetando `robots.txt`) | Alta (JSON + PDF) | Alto (PDF + URL propia) | ✅ En producción |
| Get on Board | Alta (API pública que autoriza mostrar ofertas) | Alta | Medio (nicho tecnológico) | ✅ Integrada |
| Feeds JSON propios o de socios | Alta | Alta | Variable | ✅ Soportado (`FUENTES_JSON`) |
| ATS / JSON-LD de empresas | Alta con autorización | Alta | Alto | 🔜 Fase 3 |
| MTPE Empleos Perú | Alta con convenio | — | Alto | 🔜 Gestión institucional |
| LinkedIn, Indeed, Bumeran, Computrabajo | Baja sin acuerdo | — | Muy alto | ⛔ Solo con acuerdo comercial |

## 1.4 Catálogos oficiales usados

- **Ubigeo (departamento → provincia → distrito):** `packages/core/datos/ubigeo.csv`, 1 892 distritos y 196 provincias con código INEI. Lo tomamos de [jmcastagnetto/ubigeo-peru-aumentado](https://github.com/jmcastagnetto/ubigeo-peru-aumentado), derivado de INEI y RENIEC. Para producción conviene contrastarlo con la capa oficial de distritos del INEI ([servicio ArcGIS con ubigeo](https://geosmarthosting.undp.org/arcgis/rest/services/Hosted/Distritos_INEI_2025_IDH_2017_2024/FeatureServer/layers)).
- **Carreras:** la taxonomía propia (área → carrera → especialidad) debe mapearse al [Clasificador Nacional de Programas e Instituciones de Educación Superior y Técnico-Productiva 2022 del INEI](https://www.gob.pe/en/institucion/inei/informes-publicaciones/5355494-clasificador-nacional-de-programas-e-instituciones-de-educacion-superior-y-tecnico-productiva-2022), que reemplaza al de 2018. Falta añadir una columna `carreras.codigo_inei` y hacer el mapeo (ver roadmap).
