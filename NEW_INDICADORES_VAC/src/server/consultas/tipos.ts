/**
 * RESPUESTAS CALCULADAS, NO REDACTADAS.
 *
 * Cada respuesta se arma con una consulta a la base. No hay modelo de por
 * medio, así que no hay nada que se pueda distorsionar al resumir: el número
 * que sale es el número que está guardado.
 *
 * Eso resuelve el problema que apareció con el asistente de IA, donde los
 * tres errores encontrados eran del mismo tipo — tomar un dato real y
 * volverlo más preciso o más categórico de lo que era. Aquí no hay
 * traducción posible.
 *
 * Lo que se pierde es la conversación libre: solo responde lo que sabe
 * responder. Por eso, cuando no entiende, lo dice y ofrece lo que sí puede.
 */

export type Fila = (string | number | null)[];

export type Respuesta = {
  titulo: string;
  /** Párrafos de texto. El primero debe responder la pregunta. */
  parrafos: string[];
  tabla?: {
    encabezados: string[];
    filas: Fila[];
    /** Columnas que se alinean a la derecha (números). */
    alineadas?: number[];
  };
  lista?: { texto: string; detalle?: string; estado?: "ok" | "warn" | "danger" }[];
  /** A dónde ir para verificar o actuar. */
  enlace?: { href: string; texto: string };
  /** De dónde salió la cifra. Siempre se muestra. */
  fuente: string;
};

export type SinRespuesta = {
  noEntendida: true;
  sugerencias: string[];
};

export type ResultadoConsulta = Respuesta | SinRespuesta;

export const esRespuesta = (r: ResultadoConsulta): r is Respuesta => !("noEntendida" in r);

/** Quita acentos y baja a minúsculas, para comparar sin sorpresas. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** ¿Alguna de estas palabras aparece en la pregunta? */
export function contiene(pregunta: string, ...palabras: string[]): boolean {
  return palabras.some((p) => pregunta.includes(normalizar(p)));
}
