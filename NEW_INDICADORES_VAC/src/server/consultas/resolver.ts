import "server-only";

/**
 * RESOLUTOR DE PREGUNTAS.
 *
 * Reconoce qué se está preguntando y calcula la respuesta con los datos.
 * No redacta: arma cifras y listas. Por eso no puede equivocarse al
 * resumir — el número que muestra es el que está guardado.
 *
 * El orden de las reglas importa: van de la más específica a la más
 * general. «¿cómo va Currículo?» tiene que resolverse como pregunta de área
 * antes de que la regla genérica de «cómo vamos» se la lleve.
 *
 * Cuando no entiende, lo dice y ofrece lo que sí sabe responder. Nunca
 * devuelve la respuesta más parecida: contestar otra cosa es peor que
 * admitir que no se entendió.
 */

import type { Profile } from "@/server/domain";
import {
  cargarFoto,
  avanceDe,
  conReporte,
  pct,
  plural,
  valorMeta,
  type Foto,
  type Ind,
} from "@/server/consultas/datos";
import { buscarEnEvidencias } from "@/server/consultas/buscar-evidencia";
import {
  contiene,
  normalizar,
  type ResultadoConsulta,
  type Respuesta,
} from "@/server/consultas/tipos";

/* --------------------------- reconocimiento ---------------------------- */

/** Encuentra el área nombrada en la pregunta, si la hay. */
function detectarArea(q: string, foto: Foto): string | null {
  // Primero por nombre completo, luego por la palabra distintiva. Así
  // «currículo» encuentra «Dirección de Currículo, Enseñanza y Evaluación»
  // sin que «dirección» empate con las otras cinco direcciones.
  const exacta = foto.areas.find((a) => q.includes(normalizar(a)));
  if (exacta) return exacta;

  const claves: [RegExp, string][] = [
    [/curriculo|ensenanza|evaluacion/, "Currículo"],
    [/investigacion/, "Investigación"],
    [/internacionalizacion/, "Internacionalización"],
    [/calidad/, "Calidad"],
    [/ciide/, "CIIDE"],
    [/innovacion|nuevos productos/, "Innovación"],
    [/empresariales|ciencias empresariales/, "Empresariales"],
    [/humanas|sociales/, "Humanas"],
    [/creacion|comunicacion|cultura/, "Creación"],
    [/educacion/, "Educación"],
    [/ingenieria/, "Ingeniería"],
  ];

  for (const [re, pista] of claves) {
    if (re.test(q)) {
      const encontrada = foto.areas.find((a) => normalizar(a).includes(normalizar(pista)));
      if (encontrada) return encontrada;
    }
  }
  return null;
}

function detectarPersona(q: string, foto: Foto): string | null {
  for (const p of foto.personas) {
    const partes = normalizar(p).split(" ").filter((x) => x.length > 3);
    // Con el nombre completo, o con nombre y apellido juntos. Un solo
    // apellido común daría falsos positivos.
    if (q.includes(normalizar(p))) return p;
    if (partes.length >= 2 && partes.slice(0, 2).every((x) => q.includes(x))) return p;
  }
  // Un nombre de pila solo, si es inequívoco entre las personas que hay.
  for (const p of foto.personas) {
    const pila = normalizar(p).split(" ")[0];
    if (pila.length > 3 && q.includes(pila)) {
      const cuantos = foto.personas.filter((o) => normalizar(o).split(" ")[0] === pila).length;
      if (cuantos === 1) return p;
    }
  }
  return null;
}

function detectarObjetivo(q: string, foto: Foto): number | null {
  for (const o of foto.objetivos) {
    if (q.includes(normalizar(o.nombre))) return o.idx;
  }
  const m = q.match(/objetivo\s*(?:macro\s*)?(\d)/);
  if (m) {
    const n = Number(m[1]) - 1;
    if (n >= 0 && n < foto.objetivos.length) return n;
  }
  return null;
}

/* ------------------------------ respuestas ----------------------------- */

const ordenTrabajo = (a: Ind, b: Ind) =>
  Number(a.porcentaje === null) - Number(b.porcentaje === null) ||
  (a.porcentaje ?? 0) - (b.porcentaje ?? 0);

function respArea(nombre: string, foto: Foto): Respuesta {
  const suyos = foto.indicadores.filter((i) => i.area === nombre);
  const rep = conReporte(suyos);
  const avance = avanceDe(suyos);
  const pendientes = foto.periodo ? suyos.filter((i) => !i.reportoEnPeriodoAbierto) : [];

  const parrafos = [
    `${nombre} tiene ${plural(suyos.length, "indicador", "indicadores")} y un avance de ${pct(avance)}, calculado sobre los ${rep.length} que tienen reporte.`,
  ];

  if (suyos.length - rep.length > 0) {
    parrafos.push(
      `${plural(suyos.length - rep.length, "indicador nunca ha reportado", "indicadores nunca han reportado")}: de esos no se sabe cómo van, que es distinto de ir mal.`,
    );
  }
  if (foto.periodo && pendientes.length > 0) {
    parrafos.push(
      `En ${foto.periodo.label} le ${plural(pendientes.length, "falta 1 por reportar", `faltan ${pendientes.length} por reportar`).replace(/^\d+ /, "")}.`,
    );
  }

  return {
    titulo: nombre,
    parrafos,
    tabla: {
      encabezados: ["Indicador", "Valor / meta", "Avance", "Último"],
      filas: [...suyos]
        .sort(ordenTrabajo)
        .map((i) => [
          i.nombre,
          valorMeta(i),
          i.porcentaje === null ? "sin reporte" : `${i.porcentaje}%`,
          i.periodo ?? "—",
        ]),
      alineadas: [1, 2],
    },
    enlace: { href: `/areas`, texto: "Ver el detalle con las observaciones" },
    fuente: `Calculado sobre ${plural(suyos.length, "indicador", "indicadores")} de ${nombre}.`,
  };
}

function respPersona(persona: string, foto: Foto): Respuesta {
  const suyos = foto.indicadores.filter((i) => i.autor === persona);
  const avance = avanceDe(suyos);
  const areas = [...new Set(suyos.map((i) => i.area))];

  return {
    titulo: persona,
    parrafos: [
      `${persona} aparece como quien registró el último reporte de ${plural(suyos.length, "indicador", "indicadores")}, con un avance promedio de ${pct(avance)}.`,
      areas.length === 1
        ? `Todos son de ${areas[0]}.`
        : `Repartidos en ${plural(areas.length, "área", "áreas")}: ${areas.join(", ")}.`,
    ],
    tabla: {
      encabezados: ["Indicador", "Área", "Valor / meta", "Avance", "Reporte"],
      filas: [...suyos]
        .sort(ordenTrabajo)
        .map((i) => [i.nombre, i.area, valorMeta(i), `${i.porcentaje}%`, i.periodo ?? "—"]),
      alineadas: [2, 3],
    },
    fuente:
      "Sale de quién registró el ÚLTIMO reporte de cada indicador. Si alguien reportó antes y otra persona actualizó después, aparece la segunda.",
  };
}

function respObjetivo(idx: number, foto: Foto): Respuesta {
  const o = foto.objetivos[idx];
  const suyos = foto.indicadores.filter((i) => i.objetivoIdx === idx);
  const rep = conReporte(suyos);
  const areas = [...new Set(suyos.map((i) => i.area))];

  return {
    titulo: `${idx + 1}. ${o.nombre}`,
    parrafos: [
      `Avance de ${pct(avanceDe(suyos))}, sobre ${plural(rep.length, "indicador con reporte", "indicadores con reporte")} de ${suyos.length}.`,
      `Aportan ${plural(areas.length, "área", "áreas")}. ${suyos.length - rep.length > 0 ? `${suyos.length - rep.length} sin reportar nunca.` : "Todos han reportado."}`,
      o.titulo,
    ],
    tabla: {
      encabezados: ["Indicador", "Área", "Valor / meta", "Avance"],
      filas: [...suyos]
        .sort(ordenTrabajo)
        .map((i) => [
          i.nombre,
          i.area,
          valorMeta(i),
          i.porcentaje === null ? "sin reporte" : `${i.porcentaje}%`,
        ]),
      alineadas: [2, 3],
    },
    fuente: `Se mide con: ${o.medida}`,
  };
}

function respRiesgo(foto: Foto): Respuesta {
  const criticos = foto.indicadores.filter((i) => i.estado === "rojo");
  const sinReporte = foto.indicadores.filter((i) => i.porcentaje === null);

  const porArea = new Map<string, { rojo: number; sin: number }>();
  for (const i of [...criticos, ...sinReporte]) {
    const e = porArea.get(i.area) ?? { rojo: 0, sin: 0 };
    if (i.estado === "rojo") e.rojo++;
    else e.sin++;
    porArea.set(i.area, e);
  }

  return {
    titulo: "Qué necesita atención",
    parrafos: [
      `${plural(criticos.length, "indicador está", "indicadores están")} por debajo del 40% y ${plural(sinReporte.length, "nunca ha reportado", "nunca han reportado")}.`,
      "Son dos problemas distintos: el primero reportó y va mal; del segundo no se sabe nada.",
    ],
    tabla: {
      encabezados: ["Área", "En rojo", "Sin reportar nunca", "Total"],
      filas: [...porArea.entries()]
        .sort((a, b) => b[1].rojo + b[1].sin - (a[1].rojo + a[1].sin))
        .map(([area, e]) => [area, e.rojo, e.sin, e.rojo + e.sin]),
      alineadas: [1, 2, 3],
    },
    enlace: { href: "/indicadores", texto: "Ver en Gestión de indicadores" },
    fuente: `Sobre ${plural(foto.indicadores.length, "indicador", "indicadores")}. Rojo = por debajo del 40%.`,
  };
}

function respSinReportar(foto: Foto): Respuesta {
  const sin = foto.indicadores.filter((i) => i.porcentaje === null);
  return {
    titulo: "Nunca han reportado",
    parrafos: [
      sin.length === 0
        ? "Todos los indicadores tienen al menos un reporte."
        : `${plural(sin.length, "indicador no tiene", "indicadores no tienen")} ningún reporte. No es que vayan mal: no se sabe cómo van.`,
    ],
    tabla: {
      encabezados: ["Indicador", "Área", "Objetivo macro"],
      filas: sin
        .sort((a, b) => a.area.localeCompare(b.area, "es"))
        .map((i) => [i.nombre, i.area, i.objetivo ?? "propio del área"]),
    },
    enlace: { href: "/indicadores?", texto: "Ver en Gestión de indicadores" },
    fuente: `${sin.length} de ${foto.indicadores.length} indicadores.`,
  };
}

function respPendientes(foto: Foto): Respuesta {
  if (!foto.periodo) {
    return {
      titulo: "No hay trimestre abierto",
      parrafos: ["Sin un trimestre abierto no hay nada pendiente por reportar."],
      fuente: "Los trimestres se abren desde Cierre de año.",
    };
  }
  const pend = foto.indicadores.filter((i) => !i.reportoEnPeriodoAbierto);
  const porArea = new Map<string, number>();
  pend.forEach((i) => porArea.set(i.area, (porArea.get(i.area) ?? 0) + 1));

  return {
    titulo: `Pendientes de ${foto.periodo.label}`,
    parrafos: [
      `${plural(pend.length, "indicador no ha reportado", "indicadores no han reportado")} en ${foto.periodo.label}, de ${foto.indicadores.length}.`,
      foto.diasParaCierre !== null && foto.diasParaCierre >= 0
        ? `El trimestre cierra en ${plural(foto.diasParaCierre, "día", "días")}.`
        : "El plazo del trimestre ya venció.",
    ],
    tabla: {
      encabezados: ["Área", "Pendientes"],
      filas: [...porArea.entries()].sort((a, b) => b[1] - a[1]).map(([a, n]) => [a, n]),
      alineadas: [1],
    },
    enlace: { href: "/recordatorios", texto: "Ver a quién avisarle" },
    fuente: `Un indicador cuenta como reportado si su último reporte cae en ${foto.periodo.label}.`,
  };
}

function respSinEvidencia(foto: Foto): Respuesta {
  const rep = conReporte(foto.indicadores);
  const sin = rep.filter((i) => i.evidencias === 0);
  return {
    titulo: "Reportes sin evidencia",
    parrafos: [
      `${sin.length} de ${rep.length} reportes no tienen ningún archivo ni enlace que los respalde — el ${Math.round((sin.length / Math.max(1, rep.length)) * 100)}%.`,
      "Sin respaldo la cifra no se puede auditar.",
    ],
    tabla: {
      encabezados: ["Indicador", "Área", "Avance"],
      filas: sin
        .sort((a, b) => (a.porcentaje ?? 0) - (b.porcentaje ?? 0))
        .map((i) => [i.nombre, i.area, `${i.porcentaje}%`]),
      alineadas: [2],
    },
    fuente: `Sobre los ${rep.length} indicadores que tienen reporte.`,
  };
}

function respRanking(foto: Foto, mejor: boolean): Respuesta {
  const filas = foto.areas
    .map((a) => {
      const s = foto.indicadores.filter((i) => i.area === a);
      return { area: a, avance: avanceDe(s), total: s.length, rep: conReporte(s).length };
    })
    .sort((x, y) =>
      mejor ? (y.avance ?? -1) - (x.avance ?? -1) : (x.avance ?? 999) - (y.avance ?? 999),
    );

  return {
    titulo: mejor ? "Áreas con mayor avance" : "Áreas con menor avance",
    parrafos: [
      `${filas[0].area} ${mejor ? "encabeza" : "cierra"} con ${pct(filas[0].avance)}.`,
      "Ojo con la cobertura: un área con pocos reportes puede mostrar un promedio alto que no dice mucho.",
    ],
    tabla: {
      encabezados: ["Área", "Avance", "Con reporte", "Total"],
      filas: filas.map((f) => [f.area, pct(f.avance), f.rep, f.total]),
      alineadas: [1, 2, 3],
    },
    enlace: { href: "/areas", texto: "Ver el detalle de cada área" },
    fuente: "El avance de un área es el promedio de sus indicadores con reporte.",
  };
}

function respResumen(foto: Foto): Respuesta {
  const rep = conReporte(foto.indicadores);
  const rojo = foto.indicadores.filter((i) => i.estado === "rojo").length;
  const sin = foto.indicadores.length - rep.length;

  return {
    titulo: "Cómo va el plan",
    parrafos: [
      `${foto.indicadores.length} indicadores en ${plural(foto.areas.length, "área", "áreas")}, con un avance promedio de ${pct(avanceDe(foto.indicadores))}.`,
      `${rep.length} tienen reporte y ${sin} nunca han reportado. De los que reportaron, ${rojo} están por debajo del 40%.`,
      foto.periodo
        ? `Trimestre abierto: ${foto.periodo.label}${foto.diasParaCierre !== null && foto.diasParaCierre >= 0 ? `, cierra en ${plural(foto.diasParaCierre, "día", "días")}` : ""}.`
        : "No hay ningún trimestre abierto.",
    ],
    tabla: {
      encabezados: ["Objetivo macro", "Avance", "Indicadores", "Sin reportar"],
      filas: foto.objetivos.map((o) => {
        const s = foto.indicadores.filter((i) => i.objetivoIdx === o.idx);
        return [
          `${o.idx + 1}. ${o.nombre}`,
          pct(avanceDe(s)),
          s.length,
          s.filter((i) => i.porcentaje === null).length,
        ];
      }),
      alineadas: [1, 2, 3],
    },
    enlace: { href: "/reportes", texto: "Generar el reporte completo" },
    fuente: "El avance promedio se calcula solo sobre indicadores con reporte.",
  };
}

function respBuscar(termino: string, foto: Foto): Respuesta | null {
  const t = normalizar(termino);
  if (t.length < 4) return null;
  const hallados = foto.indicadores.filter((i) => normalizar(i.nombre).includes(t));
  if (hallados.length === 0) return null;

  return {
    titulo: `Indicadores que mencionan «${termino}»`,
    parrafos: [`${plural(hallados.length, "coincidencia", "coincidencias")}.`],
    tabla: {
      encabezados: ["Indicador", "Área", "Valor / meta", "Avance"],
      filas: hallados
        .sort(ordenTrabajo)
        .map((i) => [
          i.nombre,
          i.area,
          valorMeta(i),
          i.porcentaje === null ? "sin reporte" : `${i.porcentaje}%`,
        ]),
      alineadas: [2, 3],
    },
    fuente: "Búsqueda por texto en el nombre del indicador.",
  };
}

/* ------------------------------- resolver ------------------------------ */

export async function resolver(
  profile: Profile,
  pregunta: string,
): Promise<ResultadoConsulta> {
  const q = normalizar(pregunta);
  const foto = await cargarFoto(profile);

  // De lo más específico a lo más general.
  const persona = detectarPersona(q, foto);
  if (persona && contiene(q, "reporto", "reporta", "que hizo", "cargo", "subio", "como va"))
    return respPersona(persona, foto);

  const area = detectarArea(q, foto);
  if (area) return respArea(area, foto);

  const objetivo = detectarObjetivo(q, foto);
  if (objetivo !== null) return respObjetivo(objetivo, foto);

  if (contiene(q, "sin evidencia", "no tienen evidencia", "falta evidencia", "respaldo", "adjunto"))
    return respSinEvidencia(foto);

  if (contiene(q, "nunca", "no han reportado", "sin reporte", "sin reportar nunca"))
    return respSinReportar(foto);

  if (contiene(q, "pendiente", "falta reportar", "faltan por reportar", "quien no ha reportado"))
    return respPendientes(foto);

  if (contiene(q, "riesgo", "critico", "criticos", "rojo", "mal", "peor", "atencion", "alerta")) {
    if (contiene(q, "area", "areas", "escuela", "direccion") && contiene(q, "peor", "menor"))
      return respRanking(foto, false);
    return respRiesgo(foto);
  }

  if (contiene(q, "mejor", "mayor avance", "ranking", "quien va mejor"))
    return respRanking(foto, true);

  if (contiene(q, "cierra", "plazo", "cuando", "fecha limite", "trimestre abierto"))
    return respPendientes(foto);

  if (
    contiene(q, "resumen", "como vamos", "como va el plan", "panorama", "general", "estado", "total")
  )
    return respResumen(foto);

  // Antes de rendirse: buscar el texto, primero en los nombres de los
  // indicadores y después DENTRO de las evidencias adjuntas. El orden
  // importa: si el término está en el nombre de un indicador, esa es la
  // respuesta directa; el contenido de un documento es el segundo lugar
  // donde mirar, no el primero.
  const termino = pregunta.replace(/[¿?]/g, "").trim();

  const busqueda = respBuscar(termino, foto);
  if (busqueda) return busqueda;

  const enEvidencias = await buscarEnEvidencias(termino, foto.indicadores);
  if (enEvidencias) return enEvidencias;

  return {
    noEntendida: true,
    sugerencias: [
      "¿Cómo va Currículo?",
      "¿Qué áreas están en riesgo?",
      "¿Cuáles nunca han reportado?",
      "¿Qué falta por reportar este trimestre?",
      "¿Qué reportes no tienen evidencia?",
      "¿Cómo va el objetivo 3?",
      "Resumen del plan",
      "También puedes escribir una palabra suelta y la busco en los indicadores y dentro de las evidencias adjuntas.",
    ],
  };
}
