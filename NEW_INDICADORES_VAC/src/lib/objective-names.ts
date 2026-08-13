/**
 * NOMBRES CORTOS DE LOS OBJETIVOS MACRO.
 *
 * Los enunciados reales tienen entre 30 y 40 palabras — son párrafos, no
 * títulos, y no caben en un mosaico ni en el encabezado de una tabla.
 *
 * PROVISIONAL: esto vive aquí porque `macro_challenges` todavía no tiene
 * una columna `nombre_corto`. Cuando se agregue, este archivo desaparece y
 * el nombre corto lo escribe quien crea el objetivo, que es donde debe
 * decidirse. Está en la lista de cambios de esquema pendientes.
 */

/** Palabra clave del enunciado → nombre corto acordado. */
const CLAVES: [RegExp, string][] = [
  [/redes de conocimiento/i, "Redes de Conocimiento"],
  [/agendas territoriales|articulaci[oó]n entre investigaci[oó]n/i, "Investigación y territorio"],
  [/diversificar la oferta|nuevas [aá]reas de formaci[oó]n/i, "Nueva oferta académica"],
  [/internacionalizaci[oó]n|interculturalidad/i, "Internacionalización"],
  [/gobernanza acad[eé]mica|acreditaci[oó]n/i, "Gobernanza y calidad"],
];

/**
 * Nombre corto para un enunciado largo.
 * Si ninguna clave coincide, recorta por la primera coma o a 40 caracteres —
 * feo pero legible, y señal de que hay que agregar la clave.
 */
export function shortNameFor(title: string): string {
  for (const [re, corto] of CLAVES) {
    if (re.test(title)) return corto;
  }

  const corte = title.indexOf(",");
  const base = corte > 12 && corte < 52 ? title.slice(0, corte) : title;
  return base.length > 44 ? `${base.slice(0, 41).trimEnd()}…` : base;
}
