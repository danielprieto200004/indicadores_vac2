import "server-only";

/**
 * BÚSQUEDA DENTRO DE LAS EVIDENCIAS.
 *
 * Los adjuntos se convirtieron a Markdown al subirlos, así que su contenido
 * es texto y se puede buscar. Eso permite encontrar algo que está DENTRO de
 * un PDF aunque no aparezca en el nombre del indicador — «convenios con
 * universidades de México» puede estar en la página 4 de un informe.
 *
 * Es búsqueda de texto, no interpretación: se devuelve el fragmento donde
 * aparece el término y de qué documento salió. Quien pregunta lee el
 * fragmento y juzga; nada se resume por él.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Respuesta } from "@/server/consultas/tipos";
import type { Ind } from "@/server/consultas/datos";

/** Caracteres de contexto a cada lado del término encontrado. */
const MARGEN = 130;

function fragmento(texto: string, termino: string): string {
  const i = texto.toLowerCase().indexOf(termino.toLowerCase());
  if (i < 0) return texto.slice(0, MARGEN * 2) + "…";

  const desde = Math.max(0, i - MARGEN);
  const hasta = Math.min(texto.length, i + termino.length + MARGEN);

  return (
    (desde > 0 ? "…" : "") +
    texto.slice(desde, hasta).replace(/\s+/g, " ").trim() +
    (hasta < texto.length ? "…" : "")
  );
}

export async function buscarEnEvidencias(
  termino: string,
  indicadores: Ind[],
): Promise<Respuesta | null> {
  const t = termino.trim();
  if (t.length < 4) return null;

  const supabase = await createSupabaseServerClient();

  const { data: textos } = await supabase
    .from("evidencia_texto")
    .select("ruta,nombre,markdown")
    .eq("estado", "listo")
    .ilike("markdown", `%${t}%`)
    .limit(20);

  if (!textos?.length) return null;

  // De la ruta al indicador. La ruta empieza por el área y las evidencias
  // se referencian desde los reportes, así que se busca por coincidencia
  // de la ruta dentro de `evidence_path`.
  const { data: reportes } = await supabase
    .from("progress_updates")
    .select("contribution_id,evidence_path");

  const indicadorDeRuta = new Map<string, string>();
  for (const r of (reportes ?? []) as { contribution_id: string; evidence_path: string | null }[]) {
    if (!r.evidence_path) continue;
    for (const t2 of textos as { ruta: string }[]) {
      if (r.evidence_path.includes(t2.ruta)) indicadorDeRuta.set(t2.ruta, r.contribution_id);
    }
  }

  const porId = new Map(indicadores.map((i) => [i.id, i]));

  const filas = (textos as { ruta: string; nombre: string; markdown: string }[]).map((x) => {
    const ind = porId.get(indicadorDeRuta.get(x.ruta) ?? "");
    return [
      x.nombre,
      ind?.nombre ?? "—",
      ind?.area ?? "—",
      fragmento(x.markdown, t),
    ];
  });

  return {
    titulo: `«${t}» dentro de las evidencias`,
    parrafos: [
      `Aparece en ${filas.length === 1 ? "1 documento" : `${filas.length} documentos`} adjuntos.`,
      "Se muestra el fragmento donde aparece, tal como está en el archivo.",
    ],
    tabla: {
      encabezados: ["Documento", "Indicador", "Área", "Dónde aparece"],
      filas,
    },
    fuente:
      "Búsqueda en el texto de los adjuntos convertidos. Las imágenes y las presentaciones no se pueden buscar porque no tienen texto extraíble.",
  };
}
