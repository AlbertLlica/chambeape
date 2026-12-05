# 8. Aspectos legales, seguridad y riesgos

> Entregable 14. **No es asesoría legal.** Antes de lanzar las cuentas de usuario en producción, revísalo con un abogado especializado en datos personales.

## 8.1 Marco normativo

- **Ley N.º 29733**, Ley de Protección de Datos Personales.
- **Reglamento: D. S. N.º 016-2024-JUS**, publicado el 30/11/2024. Entró en vigor 120 días después, a fines de marzo de 2025 (las fuentes difieren entre el 29 y el 30/03/2025). Deroga el D. S. 003-2013-JUS ([El Peruano](https://elperuano.pe/noticia/258993-proteccion-de-datos-personales-ejecutivo-aprueba-nuevo-reglamento-de-la-ley-n-29733), [gob.pe](https://www.gob.pe/institucion/smv/normas-legales/6426760-016-2024-jus), [LexLatin](https://lexlatin.com/entrevistas/ley-29733-cambios-reglamento-proteccion-datos--peru)). Puntos relevantes:
  - Comunicar los **incidentes de seguridad a la ANPDP en 48 horas** y, si hay afectación, también a los titulares.
  - **Oficial de datos personales** en ciertos supuestos (grandes volúmenes o muchas personas afectadas). Revisar si aplica según el crecimiento.
- **Ley 27806** (transparencia y acceso a la información pública): vía para pedir a SERVIR o al MTPE datos en formato abierto.

## 8.2 Cómo lo cumple la plataforma

| Obligación o principio | Implementación |
|---|---|
| Consentimiento previo, expreso e informado para el CV | Casilla obligatoria antes de subirlo; `usuarios.consentimiento_cv_en`; se revoca al borrar el CV |
| Finalidad y minimización | **No se guarda el archivo del CV**, solo su texto (borrable). No se recopilan datos de postulantes de las convocatorias ni de sus resultados |
| Calidad / exactitud | Las sugerencias del CV no se aplican sin confirmación del usuario |
| Decisiones automatizadas | La compatibilidad es una orientación explicada criterio por criterio, no una decisión. La política de privacidad lo dice |
| Derechos ARCO | Descarga de todos los datos (`/perfil/datos`, JSON) y eliminación inmediata de la cuenta en cascada |
| Conservación | Tarea `limpieza`: borra cuentas sin uso por 24 meses, y sesiones y enlaces vencidos |
| Seguridad | Sin contraseñas: enlace mágico de un solo uso que vence en 30 min. Solo se guardan **hashes** de tokens. Cookie `httpOnly`, `secure` y `SameSite=Lax`. Server Actions con verificación de origen (Next). Admin con Basic Auth detrás de HTTPS |
| Inscripción del banco de datos | **Pendiente (acción del titular):** inscribir el banco de datos «Usuarios y perfiles profesionales» en el Registro Nacional de Protección de Datos Personales antes de abrir las cuentas al público |
| Encargados | Brevo (correo) y el proveedor de hosting tratan datos por encargo. Si están fuera del Perú hay **flujo transfronterizo**: informarlo en la política y verificar garantías |

## 8.3 Uso de fuentes y derechos sobre publicaciones

- **Información pública del Estado** (Talento Perú y gob.pe): se reutiliza citando la fuente y enlazando a la publicación oficial; el resumen es propio. Los PDF archivados son copias de documentos públicos que se usan para verificar y citar, no para redistribuirlos masivamente.
- **Get on Board:** su API pública permite mostrar ofertas en otro sitio. Se respeta `ai-train=no`: sus datos no se usan para entrenar modelos.
- **Portales privados sin API** (LinkedIn, Indeed, Bumeran, Computrabajo): **no se extraen**. Solo con acuerdo comercial.
- **`robots.txt`:** gob.pe prohíbe paginar la búsqueda (`sheet=`) y el adaptador lo respeta.

## 8.4 Riesgos

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Talento Perú cambia su HTML o bloquea | Media | Alto | Detención automática y alerta en `/admin/fuentes`; gob.pe como respaldo; pedir datos abiertos por vía formal |
| Extracción errónea de requisitos (tablas en PDF) | Alta | Medio | Evidencia citada en cada requisito, aviso «manda lo publicado en las bases», topes en la compatibilidad, microservicio de tablas y OCR |
| Usuario confía ciegamente en el puntaje | Media | Medio | Topes (≤ 89 sin evidencia, ≤ 40 sin requisitos) y explicaciones visibles |
| Ofertas fraudulentas privadas | Media | Alto | Motor de confiabilidad (pagos, frases engañosas, sueldos atípicos, dominios no oficiales); solo fuentes autorizadas; empresas con RUC verificado |
| Brecha de datos de usuarios | Baja | Muy alto | Minimización (sin archivos de CV), hashes, eliminación; plan de respuesta en 48 h (ANPDP) |
| Crecimiento del almacenamiento de PDF | Media | Bajo | R2, `ARCHIVAR_PDF=0` o retención de binarios a 12 meses |
| Dependencia de un solo VPS | Media | Medio | Respaldos diarios (`deploy/backup.sh`), copia fuera del servidor (R2) |
