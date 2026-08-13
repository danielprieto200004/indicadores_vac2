# Plan de revisión — Tablero directivo

**Estado:** propuesta para aprobación
**Problema:** el tablero actual está construido para quien opera el sistema, no para quien lo consulta para decidir.

---

## 1. Quién lo mira, y en qué condiciones

No es un usuario frecuente. Es alguien que entra **pocas veces al trimestre**, casi siempre por una razón concreta: antes de un consejo, cuando le piden cifras, cuando alguien reporta un problema.

| | Realidad |
|---|---|
| Frecuencia de uso | Semanas o meses entre visitas. No recuerda cómo funciona. |
| Tiempo disponible | Menos de dos minutos antes de sacar una conclusión. |
| Contexto físico | Portátil en una reunión, muchas veces **proyectado**. Texto de 12 px es ilegible a tres metros. |
| Conocimiento previo | Conoce los nombres de las áreas y los objetivos. **No** conoce códigos, abreviaturas ni la estructura de la base. |
| Qué necesita salir a decir | Una frase defendible en voz alta: «vamos en X, el problema está en Y». |

De ahí se desprende todo lo demás: **el tablero no debe informar, debe concluir.** Si el vicerrector tiene que interpretar una gráfica para saber si vamos bien, el tablero falló.

---

## 2. Las cuatro preguntas, en orden

Un tablero directivo responde estas cuatro cosas y en este orden. Todo lo que no responda una de ellas sobra o va detrás de un clic.

1. **¿Vamos bien o vamos mal?** — una cifra y un juicio, no una gráfica.
2. **¿Mejoramos o empeoramos?** — comparación contra el trimestre anterior.
3. **¿Dónde está el problema?** — áreas y objetivos concretos, con nombre completo.
4. **¿Qué hago al respecto?** — a quién preguntarle, qué indicador mirar.

El tablero actual responde bien la 2, a medias la 1 y la 3, y no responde la 4.

---

## 3. Qué está mal hoy, punto por punto

| # | Problema | Por qué importa |
|---|---|---|
| 1 | **Cinco bloques compiten por la atención** (cifras, evolución, acción, áreas, matriz, tabla) sin jerarquía | Nada destaca, así que nada se lee. El ojo no sabe dónde empezar. |
| 2 | **La matriz usa códigos O1–O5** con la leyenda debajo | Obliga a cruzar referencias. Solo funciona para quien ya se sabe los objetivos de memoria. |
| 3 | **La gráfica de evolución muestra "cantidad de reportes"** | Nadie preguntó cuántos reportes hubo. La pregunta es cuánto avanzamos. La cifra que importa quedó como rótulo pequeño encima de la barra. |
| 4 | **No hay ni una frase en lenguaje natural** | Todo son cifras y colores. El vicerrector tiene que construir la conclusión él mismo, que es justo el trabajo que el tablero debía hacer. |
| 5 | **Tipografía de herramienta operativa** (12–14 px) | Ilegible proyectado. Un tablero directivo necesita cifras grandes y menos texto. |
| 6 | **Cobertura y avance mezclados sin distinguirse** | «71 % de avance» y «85 % de cobertura» se ven igual y significan cosas opuestas. Confundirlas lleva a conclusiones falsas. |
| 7 | **No hay salida a la acción** | Ningún bloque termina en «hable con X» o «revise Y». |
| 8 | **La vista de tabla está al final, colapsada** | Es la que un directivo pediría para llevarse las cifras. Debería ser una descarga visible, no un acordeón escondido. |

---

## 4. Estructura propuesta: tres niveles de profundidad

La idea es que **cada nivel se entienda sin bajar al siguiente**, y que quien tenga prisa se quede en el primero.

### Nivel 1 — La conclusión (5 segundos)

Una sola franja, tipografía grande, sin gráficas.

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│   La Vicerrectoría va en    71 %    de avance                │
│                                     ▲ 38 puntos desde Q1     │
│                                                              │
│   6 de 118 indicadores requieren atención.                   │
│   17 áreas-indicador no reportaron este trimestre.           │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

Redactado, no tabulado. Es la frase que el vicerrector va a repetir en la reunión.

### Nivel 2 — Dónde está el problema (30 segundos)

Dos bloques, lado a lado, **con nombres completos**:

```
┌───────────────────────────────┬──────────────────────────────┐
│  OBJETIVOS EN RIESGO          │  ÁREAS REZAGADAS             │
│                               │                              │
│  ✕ Internacionalización del   │  Escuela de Creación,        │
│    currículo            34 %  │  Comunicación y Cultura      │
│    4 áreas · 2 en rojo        │  3 indicadores · 22 %        │
│                               │  Responsable: —              │
│  ▲ Formación doctoral   58 %  │                              │
│    2 áreas · sin reportes     │  Dirección de Calidad        │
│                               │  5 indicadores · 41 %        │
│  ✓ Los otros 3 objetivos      │                              │
│    van en verde               │  Ver las 11 áreas →          │
└───────────────────────────────┴──────────────────────────────┘
```

Solo lo que está mal. Lo que va bien se resume en una línea: nadie necesita revisar lo que funciona.

### Nivel 3 — El detalle (a un clic)

Todo lo demás sale de la pantalla principal y vive detrás de enlaces: la matriz completa área × objetivo, el listado de indicadores, la evolución histórica, la exportación.

---

## 5. Reglas de diseño para esta audiencia

Son distintas —a veces opuestas— a las de la vista operativa. Conviene escribirlas para no volver a mezclarlas.

| Regla | Vista operativa | Vista directiva |
|---|---|---|
| Densidad | Alta: muchas filas visibles | Baja: pocas cosas, grandes |
| Tipografía mínima | 12 px | **16 px**, cifras principales ≥ 40 px |
| Nombres | Se pueden abreviar | **Nunca.** Nombre completo del área y del objetivo |
| Gráficas por pantalla | Las que hagan falta | **Una, máximo dos** |
| Texto interpretativo | Innecesario | **Obligatorio**: cada bloque abre con una frase |
| Qué se muestra | Todo, con filtros | **Solo las excepciones**: lo que está mal |
| Fin de cada bloque | Un enlace al detalle | **Una acción o un responsable** |

Dos reglas más que aplican a ambas y que ya están: el color nunca va solo (ícono + etiqueta), y los colores de estado están validados —no se tocan a ojo.

---

## 6. Cómo vamos a verificar que sí se entiende

Esto es lo que faltó la vez pasada: construí sin mirar el resultado. La verificación no es opcional y no la hago yo solo.

1. **Vista previa navegable sin sesión.** Voy a montar una ruta `/preview` con datos de forma real (mismas cantidades, mismos nombres) que se pueda abrir sin iniciar sesión. Sirve para dos cosas: que yo pueda ver lo que construyo, y que tú lo revises sin depender de tu cuenta.

2. **Prueba de los 5 segundos.** Se le muestra la pantalla a alguien 5 segundos, se tapa, y se le pregunta: *¿vamos bien o mal? ¿dónde está el problema?* Si no lo puede responder, el diseño no pasó. Se repite hasta que pase.

3. **Prueba de proyección.** Ver la pantalla a 2–3 metros, como en una sala de consejo. Todo lo que no se lea, se agranda o se saca.

4. **Prueba con un directivo real.** Antes de darlo por bueno, que lo mire alguien que no haya participado en construirlo. Ojalá alguien del nivel al que va dirigido.

5. **Revisión de las gráficas contra el catálogo de errores** y validación de la paleta con el script, como ya se hizo.

---

## 7. Plan de trabajo

| Paso | Qué | Entregable |
|---|---|---|
| 1 | Ruta `/preview` con datos de forma real, sin autenticación | Se puede ver y criticar sin correr nada |
| 2 | Rediseño del Nivel 1 (la conclusión) | Franja superior redactada, cifras grandes |
| 3 | Rediseño del Nivel 2 (objetivos en riesgo + áreas rezagadas) | Nombres completos, solo excepciones |
| 4 | Mover al Nivel 3 lo que sobra de la principal | Matriz, evolución y tabla pasan a sus propias pantallas |
| 5 | Prueba de 5 segundos + prueba de proyección | Ajustes |
| 6 | Separar definitivamente vista directiva de vista operativa | Dos pantallas distintas, no una que intenta servir a ambos |

El paso 6 es el que corrige el error de fondo: hoy `/` intenta ser tablero directivo y lista de trabajo al mismo tiempo. Deberían ser **el tablero** (para quien consulta) y **mis indicadores** (para quien reporta), y que cada rol aterrice en la que le corresponde.

---

## 8. Decisiones que necesito de ti

1. **¿La vista directiva la ve solo el rol admin, o también los decanos** sobre su propia área? Cambia si los textos hablan de «la Vicerrectoría» o de «tu escuela».
2. **¿Se proyecta en reuniones?** Si sí, subo los tamaños más de lo que propuse.
3. **¿Hay un responsable por área** al que el tablero pueda nombrar («responsable: …»)? Hoy el sistema no lo guarda, y sin eso el Nivel 2 no puede cerrar con una acción concreta.
