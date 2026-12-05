# ChambeaPE

Buscador de convocatorias de trabajo y prácticas en el Perú, pensado para **ganar tráfico SEO y monetizar con publicidad**. Corre con poca RAM, así que puede compartir un droplet pequeño con otros proyectos.

## Stack

| Capa | Tecnología |
|---|---|
| Front + back | **Next.js 16** (App Router, Server Components, Server Actions, ISR), salida `standalone` |
| BD | **PostgreSQL 17** + Drizzle ORM. En desarrollo: **PGlite** (Postgres embebido, sin Docker) |
| Búsqueda | Full-text search de Postgres (`tsvector` en español) + `ILIKE` para coincidencias parciales |
| Worker | Node + `node-cron`: vencimientos, ingesta de fuentes, alertas por email |
| Email | Brevo (API HTTP). Sin clave: se imprime en consola |
| Infra | Docker Compose con límites de memoria, Caddy o Nginx, **Cloudflare** delante |

```
apps/web       Next.js: páginas públicas, admin, API, sitemaps, ads.txt
apps/worker    Tareas programadas + CLI de importación
packages/core  Esquema de BD, conexión, catálogos (regiones/carreras), ingesta, email
deploy/        Caddyfile, nginx.conf, deploy.sh, backup.sh
```

## Desarrollo local (sin Docker)

```bash
pnpm install
cp .env.example .env          # ya apunta a PGlite: DATABASE_URL=pglite:.data/pglite
pnpm dev                      # migra, crea catálogos, abre http://localhost:3000 y carga datos REALES de Talento Perú
                              # admin: /admin (ADMIN_USER / ADMIN_PASSWORD)
```

> En local, `pnpm dev` corre **las tareas del worker dentro del mismo proceso de la web** (`WORKER_EN_WEB=1`): al arrancar trae las convocatorias reales de Talento Perú y luego sigue el cron. Esto es necesario porque PGlite admite un solo proceso a la vez. Por eso, para usar `pnpm tarea …` o `pnpm importar …` primero detén `pnpm dev`. En producción el worker es un contenedor aparte con Postgres real.

Comandos útiles:

```bash
pnpm typecheck                    # tipos de todo el monorepo
pnpm build && pnpm start          # build de producción local
pnpm importar datos.json          # importa un arreglo de convocatorias (idempotente)
pnpm tarea vencer|ingesta|alertas # ejecuta una tarea del worker una vez
pnpm db:generate                  # nueva migración tras cambiar packages/core/src/schema.ts
```

## Mapa del sitio (lo que genera tráfico e ingresos)

| Ruta | Para qué sirve | Render |
|---|---|---|
| `/` | Portada: cierran pronto, nuevas, regiones | ISR 10 min |
| `/trabajos?q=&region=&carrera=…` | Buscador con filtros (noindex con filtros) | Dinámico |
| `/trabajos/[region]` · `/[carrera]` · `/pagina/N` | **Landings SEO** con introducción generada a partir de los datos y paginación con URLs reales | ISR 15 min |
| `/convocatoria/[slug]` | **Ficha** con `JobPosting` (Google for Jobs), anuncios, similares y alerta | ISR 1 h |
| `/institucion/[slug]` | Convocatorias por entidad | ISR 30 min |
| `/guias/*` | **Contenido original** (clave para que AdSense apruebe el sitio) | Estático |
| `/alertas` | Suscripción por email con doble confirmación | Dinámico |
| `/ir/[id]` | Cuenta el clic y redirige a la publicación oficial | — |
| `/sitemap.xml`, `/robots.txt`, `/ads.txt` | SEO y publicidad | — |
| `/admin` | Crear, editar e importar (Basic Auth) | — |

Flujo de monetización: **landing → ficha (2-3 anuncios) → similares → otra ficha → salida oficial**. Cada paso es una página vista real, a diferencia de un listado que manda al usuario directo fuera del sitio.

## De dónde salen los datos (información real)

**Fuente principal: Talento Perú, de SERVIR** (`app.servir.gob.pe`). Es el portal oficial donde las entidades públicas difunden sus convocatorias CAS, 276 y 728 y de prácticas. El worker (`apps/worker/src/fuentes/servir.ts`):

- Recorre la lista de **empleo** (~370 páginas) y de **prácticas** (~15 páginas).
- Abre el detalle de cada oferta. De ahí guarda requisitos (formación, experiencia, conocimientos, competencias), funciones, sueldo o subvención, vacantes, ubicación, el cronograma (en prácticas), el **enlace a la convocatoria en la web de la entidad** y el N.° de aviso de SERVIR.
- **Incremental (cada 2 h, de 6:20 a 22:20):** empieza por lo más nuevo y se detiene tras 3 páginas sin novedades. Solo descarga el detalle de lo nuevo.
- **Completo (domingos 2:30 a. m.):** recorre todo y vuelve a descargar cada detalle para recoger correcciones de las entidades.
- **Primera carga:** con la BD vacía, la primera corrida incremental lo recorre todo. Son unas 8,000 peticiones a 1.5 s, así que tarda **unas 3 horas**. Si se interrumpe, al volver a arrancar continúa: lo ya guardado no se vuelve a descargar.
- **Buena conducta:** una petición a la vez, pausa configurable (`SERVIR_PAUSA_MS`), User-Agent con tu web de contacto y **detención automática** si el portal bloquea, cambia de formato o pide verificación. No se intenta evadir ninguna protección ni se toca el captcha (solo protege la descarga en Word, que no se usa).
- Cada ficha muestra la **fuente oficial** y enlaza a la publicación de la entidad.

```bash
SERVIR_MAX_PAGINAS=2 pnpm tarea servir   # prueba corta
pnpm tarea servir                        # incremental (o carga inicial si la BD está vacía)
pnpm tarea servir-completo               # repaso completo con refresco
pnpm db:limpiar-demo                     # borra los datos de demostración
```

> Si SERVIR cambia el HTML de su portal, el worker se detiene y lo registra en el log (`DETENIDO: …`). Habrá que ajustar el parser. Para un acceso más estable, conviene **pedir a SERVIR los datos por canal formal** (transparencia o datos abiertos).

**Segunda fuente: publicaciones de gob.pe** (`apps/worker/src/fuentes/gobpe.ts`). Muchas entidades suben ahí las bases de cada convocatoria, y cada una tiene **URL propia**. Talento Perú, en cambio, no tiene enlace directo por aviso: su detalle depende de la sesión.

- **Cada hora (6:45 a 23:45):** consulta la búsqueda pública de gob.pe (`busquedas.json`, lo más reciente primero) con unos 12 términos ("convocatoria cas", "prácticas preprofesionales", "concurso público de méritos"…).
- Solo lee la **primera página** de cada búsqueda, porque el `robots.txt` de gob.pe prohíbe paginar con `sheet=`. Por eso no recorre el archivo histórico: consulta seguido y recoge lo nuevo.
- **Salud y minería, entidad por entidad (`gobpe-sectores`, 7:15, 13:15 y 19:15, y al arrancar):** la búsqueda ordenada por fecha devuelve lo más nuevo de todo el Estado, casi igual para cualquier término, así que las convocatorias de un hospital se perdían. Esta tarea busca las entidades del sector (hospitales, institutos nacionales de salud, DIRESA/GERESA, DIRIS, redes de salud, INGEMMET, OEFA, Osinergmin, MINEM, Activos Mineros, direcciones regionales de energía y minas), descarta las que no lo son por su nombre y lee la primera página de su listado "Convocatorias de trabajo". En una prueba (9-nov-2026) encontró unas 35 convocatorias de los últimos 20 días. Muchos hospitales no publican en gob.pe sino en su propia web; esos no quedan cubiertos.
- Descarta lo que no es empleo: obras por impuestos, adquisiciones, resultados, fe de erratas, arrendamientos…
- Abre la publicación y **lee el PDF de las bases**. De ahí saca la remuneración, el lugar de trabajo, la formación, la experiencia y el cronograma, del que toma la fecha de presentación de la hoja de vida como cierre.
- Si un dato no se puede leer con seguridad, queda vacío. Nunca se inventa.
- **Región:** sale del lugar de trabajo; si no, del título ("DCR Cajamarca"), del nombre de la entidad (incluye provincias, p. ej. Canchis → Cusco), de su sede en gob.pe o de lo que más mencionan las bases.
- Si no se pudo leer el cierre, la convocatoria vence a los 20 días de publicada.
- **Sin duplicados con SERVIR:** si la convocatoria ya existe (misma entidad y mismo N.° de proceso), no se crea otra. A la ficha de SERVIR se le añaden el enlace directo de gob.pe y las bases, y el botón "Ir a la convocatoria oficial" pasa a apuntar ahí. Si gob.pe llega primero y SERVIR después, SERVIR completa esa misma ficha.

```bash
pnpm tarea gobpe            # una pasada manual
pnpm tarea gobpe-sectores   # salud y minería (unas 150-200 peticiones, ~6 min)
```

**No cubren:** la mayoría de empleos privados (solo Get on Board, ver abajo) y algunas convocatorias que una entidad publica solo en su web o redes. Para esas tienes el admin (`/admin`), la importación JSON y `FUENTES_JSON`.

**Tercera fuente (sector privado): Get on Board** (`apps/worker/src/fuentes/getonbrd.ts`). Usa su API pública, que permite mostrar sus ofertas en otros sitios. Solo guarda las de Perú, 4 veces al día, y cierra las que la API deja de mostrar. Su `robots.txt` prohíbe usar sus datos para entrenar IA, y no se usan para eso.

## Inteligencia laboral (fase 2)

Documentación completa de diseño, fuentes, costos y aspectos legales: **[docs/](docs/README.md)**.

- **Requisitos con evidencia:** cada requisito (formación, experiencia general, específica o pública, colegiatura, cursos, certificaciones, conocimientos, licencias) se guarda con su **cita literal** y, si vino de las bases, el PDF y la **página**.
- **PDF archivados** (`documentos_archivados`): archivo + texto por página + sha256. Si la entidad reemplaza las bases, se detecta.
- **Historial de cambios** (`cambios`) y **comunicados, fe de erratas y prórrogas** de gob.pe enlazados a su convocatoria.
- **Ubigeo INEI:** provincia y distrito (`packages/core/datos/ubigeo.csv`).
- **Cuentas sin contraseña** (enlace mágico), **perfil profesional**, **CV** (PDF/DOCX, con consentimiento y sin guardar el archivo), **compatibilidad 0–100 explicada**, «Mis oportunidades», seguimiento de postulaciones, **alertas avanzadas** por correo o Telegram y aviso urgente antes del cierre.
- **Estadísticas** (`/estadisticas`), **señales de confiabilidad** en cada ficha y panel de fuentes (`/admin/fuentes`).

```bash
pnpm test             # pruebas de los motores
pnpm db:reprocesar    # re-extrae requisitos, carreras y ubigeo sin descargar nada
```

## Formato de importación (`ConvocatoriaEntrada`)

```json
[{
  "titulo": "Asistente Administrativo",
  "institucion": "Municipalidad Provincial de Cusco",
  "siglas": "MPC",
  "region": "Cusco",
  "sueldo": 2500,
  "vacantes": 1,
  "fechaPublicacion": "2026-10-27",
  "fechaCierre": "2026-11-15",
  "fuenteUrl": "https://www.gob.pe/...",
  "resumen": "Con tus palabras, 1-3 frases.",
  "requisitos": ["Bachiller en Administración", "1 año de experiencia"],
  "documentos": [{ "titulo": "Bases (PDF)", "url": "https://..." }],
  "etapas": [{ "nombre": "Entrevista", "fecha": "2026-11-20" }]
}]
```

Solo son obligatorios `titulo`, `institucion` y `fuenteUrl`. La región acepta ciudades ("Trujillo" → La Libertad). Si faltan, el régimen, el nivel y las carreras se deducen del texto. **El sueldo vacío se muestra como "No especificado"**: nunca se inventa.

Para conectar una fuente automática, publica un JSON con ese formato y ponlo en `FUENTES_JSON`, o escribe un adaptador en `apps/worker/src/fuentes.ts`. Usa solo fuentes oficiales o con permiso. **No hagas scraping de portales privados de empleo** (Bumeran, Computrabajo, Indeed): sus términos lo prohíben.

## Despliegue en el droplet

Requisitos: Docker + Compose y 2 GB de RAM recomendados. Activa swap, porque `next build` usa entre 1 y 1.5 GB:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

```bash
git clone <repo> /opt/chambeape && cd /opt/chambeape
cp .env.example .env    # edita: SITE_URL, POSTGRES_PASSWORD, REVALIDATE_TOKEN, ADMIN_*, BREVO_API_KEY…
#   DATABASE_URL la fija docker-compose.yml (tiene prioridad sobre el .env).
bash deploy/deploy.sh   # build, migraciones, catálogos, arranque y revalidación
```

Luego añade el bloque de `deploy/Caddyfile` o `deploy/nginx.conf` a tu proxy. La web escucha solo en `127.0.0.1:3010` (`WEB_PORT`), así que no choca con tus otros proyectos.

Memoria asignada: Postgres 384 MB · web 512 MB · worker 256 MB. La migración solo corre al desplegar.

Respaldos: `deploy/backup.sh` (pg_dump diario con 14 días de retención). Programa el cron y copia los respaldos fuera del droplet (por ejemplo, R2 con rclone).

### Cloudflare (gratis): para que el droplet aguante mucho tráfico

1. El DNS del dominio en Cloudflare, con proxy (nube naranja) y SSL **Full (strict)**.
2. **Caching → Cache Rules**: "Eligible for cache" para el hostname, **excluyendo** `/admin*`, `/api/*`, `/ir/*` y `/alertas*`. Usa "Respect origin TTL".
   Next envía `Cache-Control: s-maxage=…, stale-while-revalidate` en las páginas ISR, así que Cloudflare las sirve sin tocar el droplet. Las páginas dinámicas (buscador, admin) se envían como `private` y no se cachean.
3. Activa Brotli, "Always Use HTTPS" y Bot Fight Mode.

## AdSense: lista para la aprobación

- [ ] Dominio propio (raíz, no subdominio), HTTPS y Search Console con el sitemap enviado.
- [ ] Datos reales cargados (borra los de demo: son de `example.com`) y **cada ficha con un resumen propio**.
- [ ] Al menos 20-30 páginas de contenido original: amplía `apps/web/contenido/guias.ts` (guías por región, anexos, SERUMS, nombramiento docente…).
- [ ] Páginas legales listas: `/privacidad`, `/terminos`, `/nosotros` y `/contacto`. Revisa sus textos en `contenido/legales.ts`.
- [ ] Postula. Al recibir el `ca-pub-…`, pon `NEXT_PUBLIC_ADSENSE_CLIENT` y redespliega. `/ads.txt` se genera solo.
- [ ] Crea los bloques en AdSense (display, **in-feed** con su `layout-key` e **in-article**) y pon sus IDs en `NEXT_PUBLIC_AD_SLOT_*`.
- [ ] En Auto Ads, activa **anclados** y **viñetas** (aprovechan la navegación interna entre fichas).
- [ ] No uses ventanas emergentes, contadores para "desbloquear" el enlace ni redes de popunder: ponen en riesgo la cuenta.

Las variables `NEXT_PUBLIC_*` se incrustan en el build: tras cambiarlas, vuelve a correr `deploy/deploy.sh`.

## Próximas fases

1. **Más ingresos sin depender de anuncios:** avisos destacados pagados (campo `destacadoHasta`, ya soportado), formatos y plantillas descargables (Culqi o Mercado Pago), y leads de institutos y universidades.
2. **Alertas por Web Push y Telegram** (gratis), además del email.
3. **Funciones tipo Indeed (cuando superes unas 100k visitas al mes):** cuentas de empresa con RUC verificado, publicación propia y "postular con mi perfil" solo para empleo privado. Requiere registrar el banco de datos personales (Ley 29733).
4. **Con unas 300k páginas vistas al mes:** Google Ad Manager + header bidding mediante un partner certificado. Añade sus líneas a `ADS_TXT_EXTRA`.
