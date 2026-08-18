# Indicadores VAC — nueva plataforma

Reconstrucción de la plataforma con foco en experiencia de usuario. Usa la
**misma base de datos Supabase** que la versión actual, así que trabaja con
datos reales desde el primer día y puede reemplazar a la anterior cuando esté
lista, sin migrar nada.

```bash
npm install
npm run dev     # http://localhost:3000
```

`.env.local` ya está copiado del proyecto original.

---

## El modelo: tres conceptos

```
OBJETIVO          Meta institucional. Tiene responsable y año.
  └── INDICADOR   Lo que se mide. Pertenece a un área.
                  Si no cuelga de un objetivo, es un indicador propio.
        └── REPORTE   Lo que se registra cada trimestre.
                      Uno por indicador por periodo, con sus evidencias.
```

Ese "si no cuelga de un objetivo" reemplaza toda la separación anterior entre
**aporte** e **indicador propio**, que eran dos tablas, dos tablas de avances,
dos vistas y dos formularios de ~530 líneas casi idénticos.

| Antes | Ahora |
|---|---|
| Reto Macro VAC | Objetivo |
| Aporte / contribución / reto del área | Indicador (con objetivo) |
| Indicador propio | Indicador (sin objetivo) |
| Avance / seguimiento | Reporte |

Vocabulario: **objetivo, indicador, reporte.** Tres palabras. Las otras
—reto macro, aporte, contribución— no aparecen en ninguna parte de la interfaz.

Además el modelo incorpora cosas que antes no existían: **periodo trimestral**
(hoy derivado de la fecha del reporte, ver `lib/period.ts`), **responsable por
indicador** y **unidad de medida**. Los dos últimos aún no tienen dónde
guardarse en el esquema viejo, así que llegan vacíos y la interfaz los muestra
como «sin asignar» — lo cual, de paso, hace visible el vacío.

## Por qué está organizada así

La decisión que gobierna la estructura es que **más adelante esto se muda a
Azure SQL**, y no queremos reescribir la aplicación cuando pase.

`server/repositories/` funciona hoy como **adaptador**: lee las tablas viejas
y devuelve el modelo nuevo. Por eso se puede trabajar con tres conceptos
mientras la base todavía tiene cinco tablas. Cuando el esquema se unifique,
esos archivos se reducen a la mitad y `Indicator.legacySource` desaparece.

```
src/
  app/                    Pantallas
  components/
    ui/                   Primitivos (botón, tabla, estado…)
    app/                  Piezas con lógica de la aplicación
  lib/
    status.ts             ← Semáforo: fuente ÚNICA de verdad
    utils.ts              Formato de fechas y números (es-CO)
  server/
    domain.ts             Tipos de dominio, sin saber nada de la base
    auth/                 Sesión y guards de autorización
    repositories/         ← ÚNICO punto que habla con la base
    supabase/             Clientes (se reemplazan al migrar)
```

**Regla que no se rompe:** ninguna pantalla ni acción consulta la base
directamente. Todo pasa por `server/repositories/`, que devuelve tipos de
`server/domain.ts`. El día de la migración se reescribe esa carpeta contra
Azure SQL y el resto de la aplicación no se entera.

---

## Qué se corrigió de la versión anterior

| Problema | Corrección |
|---|---|
| **Sin navegación en móvil** — el sidebar era `hidden md:flex` sin alternativa; desde un celular no se podía llegar a ninguna sección | Barra superior con cajón lateral (`app-nav.tsx`), cierre automático al navegar |
| **Semáforo solo por color** — invisible para quien no distingue verde/rojo | Cada estado tiene ícono con silueta propia: círculo ✓, triángulo ▲, octágono ✕, círculo punteado ○. El color nunca va solo |
| **40 indicadores como tarjetas** — imposible de escanear | Tabla densa con orden por prioridad (primero lo que necesita acción), búsqueda y filtros. Tarjetas solo en móvil |
| **`line-clamp-1` sobre el nombre del indicador** — se cortaba justo el contenido | El nombre se muestra completo; el reto queda como línea secundaria |
| **Lógica del semáforo duplicada en 4+ archivos** y ya divergida | `lib/status.ts`, una sola vez, con los umbrales documentados |
| **Sin estados vacíos** | `EmptyState` con texto según el rol |
| **Sin foco visible ni salto al contenido** | Anillo de foco consistente y enlace «Saltar al contenido» |

---

## Reglas de diseño

- **Los colores viven en `globals.css`.** Si un color no está ahí, no se usa.
  Nada de `text-green-600` suelto en un componente.
- **Números siempre con `.tabular`** para que las columnas alineen.
- **El ícono de estado no es decorativo.** Es lo que hace legible el semáforo
  sin depender del color.
- **Denso pero legible.** Mínimo `text-xs` (12px); no bajar de ahí.

---

## Estado actual

Listo:

- Sistema de diseño y tokens (claro + oscuro)
- Autenticación, guards de autorización, middleware
- Shell con navegación de escritorio y móvil
- Panorama: resumen + tabla de indicadores con búsqueda y filtros
- Pantalla de cuenta pendiente

Siguiente:

- Detalle del indicador y formulario de reporte
- Retos macro
- Gestión (áreas, usuarios, asignación de indicadores)
- Reportes y exportación

Ver `../PLAN_MIGRACION_AZURE.md` para la migración a Azure y las decisiones
pendientes.
