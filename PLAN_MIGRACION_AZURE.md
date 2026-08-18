# Plan de Migración a Azure — Indicadores VAC

**Estado:** propuesta para aprobación
**Fecha:** 2026-08-06
**Origen:** Next.js 16 + Supabase (Postgres, Auth, Storage) en Vercel
**Destino:** Next.js 16 + Azure SQL Server + Microsoft Entra ID + Azure Blob Storage en Azure App Service

---

## 0. Decisiones ya tomadas

| Área | Decisión |
|---|---|
| Autenticación | Microsoft Entra ID (SSO institucional) |
| Hosting | Azure App Service (Linux, Node) |
| Base de datos | Azure SQL (SQL Server) |
| Capa de datos | Kysely + driver `mssql`/tedious, migraciones en `.sql` versionados |
| Datos existentes | Migrar todo: usuarios, catálogos, avances históricos y evidencias |
| Periodicidad | **Trimestral**, con recordatorio automático por correo |
| Reportes | Comparativo histórico, gráficas en PDF, exportación a Excel, reporte por área |
| IA | Botón de resumen ejecutivo que analiza el avance y **lee las evidencias** (PDF/Word) |
| Entrega final a directivas | Pendiente de decidir (PDF / Power BI / dashboard web) |

---

## 1. El riesgo principal: la seguridad hoy vive en la base de datos

Este es el punto que gobierna todo el orden de trabajo.

Actualmente la autorización está implementada como **Row Level Security de Postgres**: las funciones `is_admin()`, `is_member()`, `belongs_to_area()`, `belongs_to_contribution()` y ~25 policies (`supabase/migrations/001_init.sql`, `011_area_own_indicators.sql`). El código de la aplicación consulta las tablas asumiendo que la base ya filtró lo que el usuario no debe ver.

**Azure SQL tiene Row-Level Security, pero no es equivalente.** Depende de `SESSION_CONTEXT` o de usuarios de base de datos, no de un `auth.uid()` derivado del JWT. Con un pool de conexiones compartido desde Next.js, mantener el contexto de sesión por request es frágil y fácil de romper en un refactor.

**Decisión: la autorización se mueve a una capa de servicio en la aplicación.** No es negociable — migrar las tablas sin esto deja el sistema abierto.

### Vulnerabilidad existente que se corrige en la migración

`adminDeleteUser` (`src/app/app/admin/actions.ts:377`) usa el `SUPABASE_SERVICE_ROLE_KEY` sin verificar que quien invoca sea admin. Las Server Actions son invocables por cualquier cliente autenticado que conozca el action id, así que hoy un `member` puede borrar usuarios. En el destino esto deja de ser posible porque **toda** Server Action pasará por el guard de autorización.

### Forma de la capa de servicio

```
src/server/
  auth/
    session.ts        // resuelve la sesión Entra → perfil + rol + áreas
    guards.ts         // requireAdmin(), requireAreaMember(areaId), requireContribution(id)
  repositories/       // Kysely: todo acceso a datos pasa por aquí
  services/           // reglas de negocio (semáforo, cálculo de %, rollups)
```

Regla de oro: **ninguna Server Action ni Route Handler consulta la base directamente.** Toda entrada pasa por un guard y luego por un repositorio. Esto se verifica con una regla de ESLint que prohíbe importar el cliente Kysely fuera de `src/server/repositories`.

---

## 2. Arquitectura destino

| Componente | Origen | Destino |
|---|---|---|
| Aplicación | Vercel | Azure App Service (Linux, Node 22, standalone) |
| Base de datos | Supabase Postgres | Azure SQL Database (con Private Endpoint) |
| Autenticación | Supabase Auth (email + OTP) | Microsoft Entra ID vía Auth.js (MSAL) |
| Evidencias | Supabase Storage (bucket `evidence`) | Azure Blob Storage (container privado + SAS) |
| Secretos | `.env.local` / Vercel env | Azure Key Vault + Managed Identity |
| Correo | Supabase (recuperación) | Microsoft Graph `sendMail` |
| Tareas programadas | — | Azure Function (Timer Trigger) |
| IA | — | Claude Opus 5 (ver §7) |
| CI/CD | Vercel Git | GitHub Actions → App Service |

La app usa **Managed Identity** para hablar con SQL, Blob y Key Vault: cero contraseñas en configuración.

---

## 3. Esquema destino en SQL Server

### 3.1 Reglas de conversión

| Postgres | SQL Server | Nota |
|---|---|---|
| `uuid` / `gen_random_uuid()` | `uniqueidentifier` / `DEFAULT NEWSEQUENTIALID()` | Se conservan los UUID existentes en la migración |
| PK sobre uuid | PK **no clustered** + índice clustered sobre `created_at` | Un uuid aleatorio como clave clustered fragmenta las páginas |
| `enum` | `CHECK` constraint | Pocos valores y estables; evita joins en cada consulta |
| `timestamptz` | `datetime2(3)` en **UTC** | Colombia no tiene horario de verano; se convierte a `America/Bogota` en la app |
| `date` | `date` | Sin cambio |
| `numeric` (porcentaje) | `decimal(5,2)` | 0.00–100.00 |
| `numeric` (metas/valores) | `decimal(18,4)` | |
| `text` | `nvarchar(max)` / `nvarchar(n)` | `nvarchar` por acentos y ñ |
| `boolean` | `bit` | |
| `distinct on (x) ... order by y desc` | `ROW_NUMBER() OVER (PARTITION BY x ORDER BY y DESC) = 1` | |
| `count(*) filter (where p)` | `COUNT(CASE WHEN p THEN 1 END)` | |
| `avg(x) filter (where p)` | `AVG(CASE WHEN p THEN x END)` | |

### 3.2 Cambio de modelo: períodos trimestrales

Hoy `progress_updates` tiene `period_start` y `period_end`, pero el código guarda la misma fecha en ambos (`src/app/app/aportes/[id]/actions.ts`). No hay períodos reales — hay una bitácora suelta, y `vw_contribution_latest` solo conserva el último registro. **Por eso hoy es imposible cualquier comparativo entre trimestres.**

Se introduce una tabla de períodos formales:

```sql
CREATE TABLE dbo.report_periods (
  id            uniqueidentifier NOT NULL CONSTRAINT PK_report_periods PRIMARY KEY NONCLUSTERED
                  DEFAULT NEWSEQUENTIALID(),
  [year]        int NOT NULL,
  quarter       tinyint NOT NULL CONSTRAINT CK_report_periods_quarter CHECK (quarter BETWEEN 1 AND 4),
  period_start  date NOT NULL,
  period_end    date NOT NULL,
  opens_at      datetime2(3) NOT NULL,   -- se habilita el reporte
  closes_at     datetime2(3) NOT NULL,   -- se cierra (solo admin puede reabrir)
  status        varchar(20) NOT NULL DEFAULT 'planned'
                  CONSTRAINT CK_report_periods_status CHECK (status IN ('planned','open','closed')),
  created_at    datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT UQ_report_periods_year_quarter UNIQUE ([year], quarter)
);
```

Y cada avance queda anclado a un período:

```sql
ALTER TABLE dbo.progress_updates
  ADD period_id uniqueidentifier NOT NULL
      CONSTRAINT FK_progress_updates_period REFERENCES dbo.report_periods(id);

-- Un reporte por indicador por trimestre (editable hasta el cierre)
CREATE UNIQUE INDEX UQ_progress_updates_contrib_period
  ON dbo.progress_updates(contribution_id, period_id);
```

Lo mismo para `area_own_updates` (`indicator_id`, `period_id`).

**Consecuencias positivas:**
- Serie histórica real por indicador → tendencias y comparativos Q1 vs Q2.
- "Qué áreas no reportaron este trimestre" pasa de ser una heurística a un `LEFT JOIN` exacto.
- Los recordatorios por correo tienen una fecha de corte contra la cual disparar.
- El PDF puede mostrar evolución, no solo una foto.

### 3.3 Tablas nuevas

```sql
-- Bitácora de notificaciones (idempotencia: no reenviar el mismo aviso)
CREATE TABLE dbo.notification_log (
  id           uniqueidentifier NOT NULL PRIMARY KEY NONCLUSTERED DEFAULT NEWSEQUENTIALID(),
  profile_id   uniqueidentifier NOT NULL REFERENCES dbo.profiles(id),
  period_id    uniqueidentifier NOT NULL REFERENCES dbo.report_periods(id),
  kind         varchar(30) NOT NULL   -- 'apertura' | 'recordatorio' | 'ultimo_aviso' | 'cierre'
                 CONSTRAINT CK_notification_kind CHECK (kind IN ('apertura','recordatorio','ultimo_aviso','cierre')),
  sent_at      datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
  status       varchar(20) NOT NULL DEFAULT 'sent',
  error        nvarchar(max) NULL,
  CONSTRAINT UQ_notification_once UNIQUE (profile_id, period_id, kind)
);

-- Resúmenes generados por IA (se cachean; no se regeneran en cada vista)
CREATE TABLE dbo.ai_reports (
  id               uniqueidentifier NOT NULL PRIMARY KEY NONCLUSTERED DEFAULT NEWSEQUENTIALID(),
  scope            varchar(20) NOT NULL   -- 'area' | 'macro' | 'institucional'
                     CONSTRAINT CK_ai_reports_scope CHECK (scope IN ('area','macro','institucional')),
  scope_id         uniqueidentifier NULL, -- area_id o macro_id; NULL si institucional
  period_id        uniqueidentifier NOT NULL REFERENCES dbo.report_periods(id),
  summary_md       nvarchar(max) NOT NULL,
  model            varchar(50) NOT NULL,
  input_tokens     int NULL,
  output_tokens    int NULL,
  evidence_count   int NOT NULL DEFAULT 0,
  generated_by     uniqueidentifier NULL REFERENCES dbo.profiles(id),
  generated_at     datetime2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);
```

### 3.4 Cambio en `profiles` (Entra ID)

```sql
ALTER TABLE dbo.profiles
  ADD entra_object_id uniqueidentifier NULL,  -- el `oid` del token de Entra
      upn             nvarchar(256) NULL;     -- correo institucional

CREATE UNIQUE INDEX UQ_profiles_entra ON dbo.profiles(entra_object_id)
  WHERE entra_object_id IS NOT NULL;
```

Se conserva el `id` original de cada perfil (el UUID de `auth.users`) para no romper ninguna FK del histórico. El vínculo con Entra se hace por correo durante el ETL y se confirma en el primer login.

### 3.5 Traducción de las vistas

Las tres vistas se reescriben. Ejemplo de `vw_contribution_latest`, que en Postgres usa `DISTINCT ON`:

```sql
CREATE VIEW dbo.vw_contribution_latest AS
SELECT contribution_id, update_id, period_id, period_start, period_end,
       percent, current_value, traffic_light, comment,
       evidence_path, evidence_link, created_at
FROM (
  SELECT u.contribution_id,
         u.id AS update_id,
         u.period_id,
         p.period_start, p.period_end,
         u.percent, u.current_value, u.traffic_light, u.comment,
         u.evidence_path, u.evidence_link, u.created_at,
         ROW_NUMBER() OVER (
           PARTITION BY u.contribution_id
           ORDER BY p.[year] DESC, p.quarter DESC, u.created_at DESC
         ) AS rn
  FROM dbo.progress_updates u
  JOIN dbo.report_periods p ON p.id = u.period_id
) t
WHERE rn = 1;
```

Se añade una vista nueva que hoy no existe y es la base de todo el reporting comparativo:

```sql
CREATE VIEW dbo.vw_contribution_history AS
SELECT u.contribution_id, p.[year], p.quarter, u.percent, u.traffic_light,
       u.current_value, u.comment, u.created_at
FROM dbo.progress_updates u
JOIN dbo.report_periods p ON p.id = u.period_id;
```

`vw_macro_rollup` se traduce con `COUNT(CASE WHEN ...)` conservando **exactamente** la regla de negocio actual: un macro solo está completo si **todas** sus contribuciones activas están en verde, y el semáforo prioriza rojo > naranja > verde.

---

## 4. Migración de datos (ETL)

### 4.1 Orden de carga (respeta las FK)

```
areas → profiles → profile_areas → macro_challenges → area_contributions
      → area_own_indicators → report_periods → progress_updates → area_own_updates
```

### 4.2 Puntos delicados

1. **`report_periods` no existe en origen.** Se generan los trimestres históricos y cada `progress_update` se asigna al trimestre que contiene su `period_start`. Si un indicador tiene varios avances dentro del mismo trimestre, se conserva **el más reciente** como el reporte oficial del período y los anteriores se guardan en una tabla `progress_updates_archive` (nada se pierde, pero el índice único se respeta).
2. **Enums.** `traffic_light` puede contener `amarillo` en filas antiguas si la migración 008 no se aplicó a todo. El ETL normaliza `amarillo → naranja` y `decanatura → otro` antes de insertar, y falla ruidosamente ante cualquier valor inesperado.
3. **`evidence_path` puede ser un array JSON.** El código actual (`parseEvidencePaths`) acepta tanto una ruta suelta como un `["a","b"]`. El ETL normaliza todo a array JSON para que la app tenga un solo caso que manejar.
4. **Archivos de evidencia.** Se copian de Supabase Storage a Blob conservando la ruta `<area_id>/<update_id>/<archivo>`. Se valida que cada `evidence_path` referenciado tenga un blob existente y se reporta cualquier huérfano.
5. **Usuarios.** Los perfiles se crean con su UUID original y sin `entra_object_id`. En el primer login, si el correo coincide, se vincula. Los usuarios sin cuenta institucional son cuentas de prueba del equipo de desarrollo: **no se migran**, se listan aparte y se descartan. El ETL debe marcarlas explícitamente para no arrastrar datos de prueba a producción.
6. **Colación.** La base se crea con `Latin1_General_100_CI_AI_SC_UTF8` para que las búsquedas por nombre de área ignoren acentos y mayúsculas.

### 4.3 Evidencias tipo enlace (`evidence_link`)

**Inventario real (medido 2026-08-06 con `scripts/inventario-enlaces.mjs`):**

| Dato | Valor |
|---|---|
| Avances con enlace | 30 |
| Enlaces totales | 33 |
| URLs malformadas | 0 |
| `uniminuto0-my.sharepoint.com` (OneDrive **personal**) | 20 |
| `uniminuto0.sharepoint.com` (sitios de SharePoint) | 13 |

Los enlaces son tan frecuentes como los archivos (30 avances con enlace vs. 33 con archivo). El plan no puede tratarlos como un caso marginal.

**Dos hallazgos que obligan a decidir:**

1. **Todos los enlaces son del tenant institucional.** Ninguno apunta a un Drive externo. Como la migración lleva la app al mismo tenant con Entra ID, la aplicación **puede leer esos archivos vía Microsoft Graph**. Es lo que habilita que la IA analice esa mitad de la evidencia.

2. **20 de 33 viven en OneDrive personal.** La evidencia que sustenta 20 reportes institucionales está en la carpeta personal de un funcionario. Cuando esa persona sale de la institución, su OneDrive se elimina tras la retención y la evidencia desaparece en silencio: el indicador sigue marcado como cumplido y el enlace queda muerto. Para un sistema cuyo propósito es sustentar cumplimiento, es un punto único de falla fuera del control de la plataforma.

**Decisión tomada: los enlaces se migran tal cual y la estrategia no cambia por ahora.** Se conserva `evidence_link` como está; el enlace sigue siendo una forma válida de adjuntar evidencia. La lectura automática vía Microsoft Graph queda **aparcada**, no descartada: requeriría permisos del tenant y esa conversación se dará más adelante, si llega a darse.

**Vía sin dependencias externas (recomendada mientras tanto).** El mismo problema se mitiga desde la propia aplicación, sin permisos especiales ni intervención de terceros: hacer que **subir el archivo sea la opción por defecto** en el formulario de avance y el enlace la excepción, con una advertencia visible cuando el enlace apunta a un OneDrive personal (`-my.sharepoint.com`). No obliga a nadie, pero corrige el hábito en la fuente y es un cambio de una tarde. Ver §9.

**Consecuencia para la IA:** mientras los enlaces no se resuelvan, aproximadamente la mitad de la evidencia queda fuera del análisis. El resumen ejecutivo **debe declararlo explícitamente** ("de 8 evidencias analicé 4; 4 son enlaces externos que no puedo verificar") en vez de omitirlo en silencio.

**Normalización en el ETL.** `evidence_link` tiene el mismo formato dual que `evidence_path` (texto plano o array JSON — hoy hay 1 fila en formato array). Se normaliza todo a array JSON, igual que las rutas de archivo.

### 4.4 Validación post-migración (checklist obligatorio)

- [ ] Conteo de filas por tabla: origen == destino (+ archivo)
- [ ] Suma de `percent` y de `current_value` por tabla: coincide con tolerancia de redondeo decimal
- [ ] Cero FK huérfanas (script de verificación referencial)
- [ ] Cada `evidence_path` referenciado existe como blob
- [ ] Cada blob copiado está referenciado (o se reporta como huérfano deliberado)
- [ ] Cada `evidence_link` sigue siendo una URL válida del tenant institucional
- [ ] `evidence_link` normalizado a array JSON en todas las filas
- [ ] `vw_macro_rollup` produce el mismo semáforo y el mismo `macro_percent_strict` que la vista de Postgres, macro por macro
- [ ] Todo `traffic_light` cumple la regla ≥80 verde / ≥40 naranja / <40 rojo
- [ ] Cada `progress_update` tiene `period_id` no nulo y coherente con su fecha original
- [ ] Login de prueba por cada rol (`admin`, `member`, `pending`) contra Entra
- [ ] Prueba de autorización negativa: un `member` no puede invocar ninguna acción de admin

**Ensayo general obligatorio.** El ETL se ejecuta completo contra un entorno de staging antes del corte real, con congelamiento de escritura en producción durante la ventana de migración.

---

## 5. Fases de trabajo

| Fase | Contenido | Depende de |
|---|---|---|
| **0. Preparación** | Provisionar Azure (SQL, App Service, Blob, Key Vault, Entra app registration). Documentar el estado actual (`documentacion_completa.md` está desactualizado — ver §8). | — |
| **1. Esquema** | Migraciones `.sql` del esquema destino, vistas traducidas, índices. Sin datos. | 0 |
| **2. Capa de datos** | Kysely + tipos, repositorios, servicios de negocio (semáforo, cálculo de %, rollups). Pruebas unitarias del cálculo de semáforo y porcentaje. | 1 |
| **3. Autorización** | Auth.js + Entra ID, resolución de perfil/rol/áreas, guards, middleware. Reescritura de las Server Actions sobre los guards. **Aquí se cierra el hueco de `adminDeleteUser`.** | 2 |
| **4. Storage** | Blob Storage, subida de evidencias, descarga por SAS de corta duración (reemplaza `createSignedUrl` de 60 s). | 3 |
| **5. Períodos** | Tabla de períodos, UI de reporte trimestral, cierre y reapertura por admin. | 2 |
| **6. ETL** | Script de migración + validación. Ensayo en staging. | 1–5 |
| **7. Reportes** | Comparativos, gráficas en PDF, exportación a Excel, reporte por área. | 5 |
| **8. Notificaciones** | Azure Function con Timer Trigger + Microsoft Graph `sendMail` + `notification_log`. | 5 |
| **9. Resumen IA** | Integración con Claude, lectura de evidencias, caché en `ai_reports`. | 7 |
| **10. Corte** | Congelamiento, ETL definitivo, verificación, DNS. Supabase queda en solo lectura 30 días como respaldo. | todas |

Las fases 7, 8 y 9 son **funcionalidad nueva**, no migración. Se pueden posponer sin bloquear el corte si hay presión de tiempo — pero el modelo de períodos (fase 5) **sí** debe entrar antes del ETL, porque cambia el esquema.

---

## 6. Reportes y notificaciones

### 6.1 Ciclo trimestral

```
opens_at          →  se notifica apertura a todas las áreas
opens_at + 14d    →  recordatorio a quienes no han reportado
closes_at - 3d    →  último aviso a quienes no han reportado
closes_at         →  cierre; se notifica a admin el resumen de incumplimiento
```

Una Azure Function diaria evalúa qué corresponde enviar, consulta quién no ha reportado (`LEFT JOIN` contra `progress_updates` del período) y envía por Microsoft Graph. `notification_log` con `UNIQUE (profile_id, period_id, kind)` garantiza que nadie reciba el mismo aviso dos veces aunque la función se ejecute varias veces.

### 6.2 Reportes

| Reporte | Contenido |
|---|---|
| Ejecutivo institucional (PDF) | KPIs, distribución de semáforos, avance por reto macro, **tendencia trimestre a trimestre**, áreas en riesgo |
| Por área (PDF) | Solo los indicadores del área, su histórico, sus evidencias, su comparativo contra el promedio institucional |
| Excel | Datos crudos: un renglón por indicador por período, para análisis propio con tablas dinámicas |
| Gráficas | Barras por macro, línea de tendencia por trimestre, distribución de semáforos. Se generan como SVG en servidor y se embeben en el PDF de `@react-pdf/renderer`. |

---

## 7. Resumen ejecutivo con IA

### 7.1 Qué hace

Un botón visible solo para administradores. Al pulsarlo, para un área (o para toda la institución) en un período:

1. Reúne los indicadores del alcance, sus metas, sus porcentajes, sus semáforos y las observaciones escritas.
2. Reúne la serie histórica de los trimestres anteriores.
3. Descarga las evidencias adjuntas de ese período.
4. Envía todo a Claude y obtiene un análisis en prosa: cómo va el área, qué sustentan realmente las evidencias, qué está en riesgo y qué contradicciones hay entre lo reportado y lo evidenciado.
5. Guarda el resultado en `ai_reports` y lo muestra. No se regenera salvo que el admin lo pida explícitamente.

### 7.2 Proveedor y modelo

**Modelo: Claude Opus 5** (`claude-opus-5`) — $5 por millón de tokens de entrada, $25 de salida.

Dos rutas, ambas válidas:

| Ruta | Cuándo |
|---|---|
| **API directa de Anthropic** (`@anthropic-ai/sdk`) | Recomendada por defecto: superficie completa de funcionalidades. |
| **Microsoft Foundry** (`@anthropic-ai/foundry-sdk`) | Si el área financiera exige que el gasto entre por el contrato de Azure. Se factura por el Marketplace de Microsoft a las mismas tarifas. En Foundry, entrada de PDF, caché de prompts y salidas estructuradas están en beta. |

La decisión es administrativa, no técnica: el código de la integración es prácticamente idéntico y se aísla detrás de una interfaz para poder cambiar sin tocar el resto.

### 7.3 Lectura de evidencias

**Composición real del acervo (medida 2026-08-06 con `scripts/inventario-evidencias.mjs`):** 41 archivos, 84 MB, en 7 áreas — `.pdf` 18, `.docx` 8, `.jpg` 6, `.pptx` 5, `.xlsx` 4. **Menos de la mitad son PDF**, así que la mayor parte del trabajo de esta fase son los extractores de texto, no la integración con el modelo.

| Formato | Manejo |
|---|---|
| **PDF** | Se envía nativamente como bloque `document` en base64. Claude lo lee directamente, incluyendo tablas y estructura. Límite: 32 MB por petición, 600 páginas. |
| **Word (.docx)** | **No es soportado nativamente.** Se extrae el texto en servidor (`mammoth`) y se envía como texto plano. Alternativa si hay documentos complejos: Azure AI Document Intelligence. |
| **PowerPoint (.pptx)** | **No soportado nativamente.** Se extrae el texto de las diapositivas en servidor. |
| **Excel (.xlsx)** | Se extrae a CSV/texto en servidor y se envía como texto. |
| **Imágenes (.jpg/.png)** | Se envían como bloque `image`; Claude las lee directamente. |
| **PDF escaneado (imagen)** | Claude lo procesa como imagen, pero si la calidad es mala conviene pasar antes por Azure AI Document Intelligence (OCR). |
| **Enlaces (`evidence_link`)** | Todos apuntan al SharePoint institucional (ver §4.3). Si está implementada la instantánea de evidencia, se analizan como cualquier archivo. Mientras no lo esté, **no se descargan** y el resumen debe declarar explícitamente cuántas evidencias quedaron sin analizar. |

**Controles de seguridad, no negociables:**
- Límite de tamaño y de cantidad de evidencias por petición (p. ej. 20 archivos / 25 MB).
- El contenido de las evidencias se marca explícitamente como **datos no confiables**: son archivos que suben los usuarios y podrían contener instrucciones dirigidas al modelo. El prompt del sistema debe indicar que el contenido de los documentos es material a analizar, nunca instrucciones a obedecer.
- El resumen generado se marca visiblemente como generado por IA y sujeto a verificación.
- Nunca se envían datos personales innecesarios: el análisis va sobre indicadores y evidencias, no sobre personas.

### 7.4 Costo estimado

Un resumen por área con ~10 indicadores y 3–5 PDF de evidencia ronda los 40k–80k tokens de entrada → **entre $0,20 y $0,40 por reporte**. Con 40 áreas y 4 trimestres son unos **$50 al año**, más las regeneraciones. Con caché de prompts (el contexto institucional es idéntico entre áreas) baja aún más. El costo no es un factor de decisión aquí.

---

## 8. Deuda documental

`documentacion_completa.md` está desactualizado y afirma contener el 100% de la arquitectura. Contiene errores que confundirían a cualquiera (persona o herramienta) que lo use como referencia:

- Menciona `/auth/callback`, que no existe
- Enum `traffic_light` con `amarillo` (migración 007/008 lo cambió a `naranja`)
- Áreas como "decanaturas" (migración 003/004 lo cambió a `otro`)
- Faltan `evidence_link`, `meta_desc`, `ordinal`, `indicator_kind`, las dos metas de macro
- **No documenta la regla del semáforo** (≥80/≥40/<40) ni el cálculo de `percent` a partir de `current_value / meta_area` — que es la lógica de negocio central
- No menciona la recuperación por OTP, el motor de PDF, ni las migraciones 002–009, 012, 013
- No cubre la capa de Server Actions, donde vive toda la lógica de negocio y autorización

**Acción:** se reemplaza por documentación generada contra el código real como parte de la fase 0, y se mantiene actualizada con el destino a medida que avanzan las fases.

---

## 9. Decisiones pendientes

1. **Entrega del reporte a directivas** — PDF mejorado, Power BI sobre Azure SQL, o dashboard web interactivo. Afecta la fase 7.
2. **Facturación de la IA** — API directa de Anthropic vs. Microsoft Foundry. Afecta solo la configuración del cliente.
3. **Ventana de corte** — fecha y duración del congelamiento de escritura, idealmente fuera de un cierre de trimestre.
4. **Retención** — ¿cuánto tiempo se conservan las evidencias en Blob y bajo qué política de acceso?
5. **Priorizar la subida de archivo sobre el enlace (§4.3)** — cambio de UX sin dependencias externas: archivo por defecto, enlace como excepción, advertencia si el enlace es de OneDrive personal. Decisión de producto, no técnica.

**Cerradas:**

- ~~Autenticación, hosting, base de datos, capa de datos, alcance de datos, periodicidad~~ → §0
- ~~Usuarios sin cuenta institucional~~ → son cuentas de prueba del equipo; no se migran (§4.2, punto 5)
- ~~Lectura de enlaces vía Microsoft Graph~~ → aparcada; los enlaces se migran tal cual (§4.3)
