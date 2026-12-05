# ChambeaPE – Job Intelligence Perú: documentación

Entregables de investigación, diseño e implementación pedidos en la especificación «Job Intelligence Perú».

| # | Entregable | Documento |
|---|---|---|
| 1–2 | Investigación de fuentes y matriz de viabilidad | [01-fuentes.md](01-fuentes.md) |
| 3–5 | Comparativa tecnológica, arquitectura y diagramas de flujo | [02-arquitectura.md](02-arquitectura.md) |
| 6–7 | Diagrama entidad-relación y modelo PostgreSQL | [03-modelo-datos.md](03-modelo-datos.md) |
| 8–9 | Motor de extracción y procesamiento de PDF | [04-extraccion-y-pdf.md](04-extraccion-y-pdf.md) |
| 10 | Algoritmo de compatibilidad | [05-compatibilidad.md](05-compatibilidad.md) |
| 11–12 | Alertas y dashboard | [06-alertas-y-dashboard.md](06-alertas-y-dashboard.md) |
| 13 | Infraestructura y costos | [07-infraestructura-costos.md](07-infraestructura-costos.md) |
| 14 | Riesgos legales y técnicos | [08-legal-y-riesgos.md](08-legal-y-riesgos.md) |
| 15 | Roadmap | [09-roadmap.md](09-roadmap.md) |

## Estado frente a la especificación

| Módulo | Estado |
|---|---|
| A. Clasificación (carrera, nivel, régimen, ubigeo) | ✅ |
| B. Compatibilidad perfil/CV ↔ requisitos | ✅ Reglas con evidencia; la capa semántica queda condicionada a una evaluación |
| C. Duplicados | ✅ |
| D. Seguimiento de plazos | ✅ |
| E. Recomendación | ✅ Por compatibilidad |
| F. Salary Intelligence | ✅ Medianas por carrera (por región y experiencia: Fase 3) |
| G. Analytics | ✅ `/estadisticas` |
| H. Detección de cambios | ✅ Campos, comunicados y fe de erratas, cambio de bases (sha256) |
| I. Confiabilidad | ✅ Señales heurísticas en la ficha |
| PDF escaneados (OCR) y tablas | ⏳ Microservicio Python (Fase 3) |
| Fuentes privadas masivas (LinkedIn, Indeed, Bumeran, Computrabajo) | ⛔ Sin vía autorizada; solo con acuerdos |
| Suscripciones / SaaS de pago | ⏳ Fase 4 |

## Comandos nuevos

```bash
pnpm test                 # pruebas de los motores (requisitos, compatibilidad, CV, ubigeo, confiabilidad)
pnpm db:reprocesar        # re-extrae requisitos, carreras y ubigeo sin descargar nada
pnpm tarea getonbrd       # fuente privada (API pública de Get on Board)
pnpm tarea alertas-usuarios | cierres | coincidencias | limpieza | telegram
```
