# 7. Infraestructura y costos

> Entregable 13. **Los precios cambian.** Los marcados como «publicado» provienen de comparativas de 2026 que coinciden entre sí, pero **no** los verificamos en la página oficial de cada proveedor. Todo lo demás es **estimación** nuestra. Confirma en las páginas de precios oficiales antes de decidir.

## 7.1 Proveedores

| Proveedor | Referencia | Ventaja | Desventaja |
|---|---|---|---|
| Hetzner Cloud | CX22 (2 vCPU, 4 GB) ≈ €4–5/mes; CX32 (4 vCPU, 8 GB) ≈ €7,6–8,8/mes (publicado en comparativas; subió en abril de 2026) | El más barato por GB de RAM | Centros de datos en UE/EE. UU.: más latencia hacia Perú (mitigada con Cloudflare) |
| DigitalOcean | Droplet 2 vCPU / 4 GB ≈ US$ 24/mes (publicado en comparativas) | Simple; el proyecto ya está desplegado ahí | ~5× más caro que Hetzner |
| Oracle Cloud | Capa «Always Free» con instancias Arm | Gratis | Disponibilidad irregular y riesgo de recuperación de cuentas inactivas |
| AWS / Google Cloud | Pago por uso | Servicios gestionados (RDS, Cloud SQL) | Caro para este tamaño |
| Cloudflare | Proxy, caché, WAF básico: gratis. R2 sin cargo de salida | Absorbe el tráfico de las páginas ISR | — |

**Recomendación:** seguir con 1 VPS + Cloudflare hasta ~100 000 ofertas. Separar la base de datos (VPS dedicado o gestionado) recién a escala.

## 7.2 Estimaciones mensuales (US$, aproximadas)

| Rubro | MVP (≤ 10 000 ofertas) | 100 000 ofertas | Mayor escala (≥ 1 M, multi-tenant) |
|---|---|---|---|
| Cómputo (web + worker) | 5–24 (1 VPS 4 GB) | 15–50 (VPS 8 GB) | 150–400 (2–4 nodos + balanceador) |
| PostgreSQL | incluido | incluido o 15–30 (VPS aparte) | 100–300 (gestionado con réplica) |
| PDF archivados | ~2 MB por PDF medido (91 MB / 44 PDF). ~2 000 PDF/mes ≈ 4 GB/mes: disco local o R2 ≈ 0–1 | 40–80 GB acumulados: R2 ≈ 1–2 | Política de retención: borrar el binario tras 12 meses y conservar el texto |
| OCR | 0 (pendiente) | 0–10 (Tesseract en el mismo VPS) | 20–100 |
| Correo (Brevo) | 0 (plan gratuito) | 10–30 | 50–200 |
| Telegram | 0 | 0 | 0 |
| WhatsApp | — | Opcional: por conversación | Según uso |
| IA (embeddings/LLM) | 0 (reglas) | 0–30 (embeddings locales o vía API en lote) | 50–500 (RAG con caché de respuestas) |
| Observabilidad (Sentry, Grafana Cloud) | 0 (planes gratuitos) | 0–30 | 50–150 |
| **Total aproximado** | **~5–30** | **~40–180** | **~550–1 700** |

Las cifras de IA dependen del modelo y de su precio vigente. Con reglas, el costo marginal por usuario es casi cero, lo que permite un plan gratuito generoso.

## 7.3 Ajustes de despliegue incluidos

- Volumen para los PDF archivados del worker (`ALMACEN_DIR`). Para no archivar binarios: `ARCHIVAR_PDF=0` (se conserva el texto y la huella).
- `pg_trgm` viene en `postgres:17-alpine`. Para pgvector habría que usar la imagen `pgvector/pgvector:pg17`.
- Sentry, Prometheus y Grafana **no se instalan aún**: con un solo VPS, la tabla `ejecuciones` + `/admin/fuentes` + los logs de Docker bastan. Añadirlos al pasar a más de un nodo.
