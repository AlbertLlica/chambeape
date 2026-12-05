# 6. Alertas y experiencia de usuario

> Entregables 11 y 12.

## 6.1 Canales

| Canal | Estado | Costo | Notas |
|---|---|---|---|
| Correo (Brevo, API HTTP) | ✅ | Plan gratuito con límite diario; luego planes de pago (ver brevo.com/pricing) | Doble confirmación para suscriptores sin cuenta |
| Telegram (Bot API oficial) | ✅ | Gratis | Vinculación con `t.me/<bot>?start=<código>` de un solo uso; el worker lee `getUpdates` (sin webhook público) |
| Web Push | 🔜 Fase 4 | Gratis | Requiere *service worker* y claves VAPID |
| WhatsApp Business (Cloud API) | 🔜 Fase 4 | Por conversación, con plantillas aprobadas por Meta | Solo si hay demanda que lo justifique |

## 6.2 Configuración de una alerta (usuarios registrados)

Carrera, departamento, provincia, régimen o tipo de contrato, sector público/privado, modalidad, nivel, sueldo mínimo, palabras clave (hasta 5) y **compatibilidad mínima**. Canal: correo o Telegram. Máximo 10 alertas por usuario.

> «CAS para Ingeniería de Sistemas en Arequipa, desde S/ 3 000 y compatibilidad ≥ 80 %» → carrera = Ingeniería de Sistemas e Informática, región = Arequipa, régimen = CAS, sueldo mínimo = 3000, compatibilidad mínima = 80.

**Urgentes:** las convocatorias **guardadas** que cierran en ≤ 2 días generan un aviso (Telegram si está vinculado; si no, correo) una sola vez (`seguimientos.aviso_cierre_en`).

## 6.3 Pantallas

| Sección pedida | Ruta | Contenido |
|---|---|---|
| Inicio | `/` | Cierran pronto, nuevas, regiones, estadísticas |
| Buscador | `/trabajos` | Texto + departamento, **provincia**, carrera, **sector**, régimen, nivel, **modalidad**, sueldo, **fecha de publicación**, orden. Funciona sin JavaScript |
| Convocatorias públicas | `/convocatoria/[slug]` | Entidad, régimen, código, remuneración, ubicación por ubigeo, **requisitos clasificados con evidencia**, bases PDF, cronograma, **cambios y comunicados**, **señales de confiabilidad**, compatibilidad personal |
| Mi perfil profesional | `/perfil` | Datos, preferencias, trayectoria, CV con sugerencias confirmables, alertas, Telegram, descargar y eliminar datos |
| Mis oportunidades | `/mis-oportunidades` | Compatibilidad, requisitos cumplidos y pendientes, fecha límite, estado de la postulación |
| Analytics | `/estadisticas` | Demanda por carrera y región, sueldo mediano por carrera (rango intercuartil en el tooltip), tendencia semanal, entidades y empresas que más convocan |
| Admin | `/admin/fuentes` | Estado de las fuentes, ejecuciones, errores, PDF archivados |

La ficha pública sigue en **ISR + caché de Cloudflare**: la parte personal (compatibilidad y guardar) se pide desde el navegador a `/api/compatibilidad/[id]` con `Cache-Control: private, no-store`.
