import "server-only";

import { createSupabaseServerClient } from "@/server/supabase/server";

/**
 * LECTURA DE EVIDENCIAS BAJO DEMANDA.
 *
 * El asistente NO recibe el contenido de los documentos en cada consulta.
 * Recibe la fotografía del plan —cifras y observaciones— y, si la pregunta
 * lo exige, pide leer un documento concreto.
 *
 * Es la diferencia entre pagar por 39 documentos en cada pregunta o pagar
 * solo por el que hace falta. La mayoría de las preguntas («cómo va tal
 * área») se responden sin abrir ningún archivo.
 */

/** Lo que el modelo puede pedir. Se le describe en sus propias palabras. */
export const HERRAMIENTA_EVIDENCIA = {
  name: "leer_evidencia",
  description:
    "Lee el contenido de los archivos adjuntos a un indicador. Úsala SOLO si la pregunta " +
    "requiere saber qué dice un documento, no para preguntas sobre cifras o avances — esos " +
    "ya están en la fotografía del plan. Devuelve el texto de los archivos o explica por qué " +
    "no se pudo leer alguno.",
  input_schema: {
    type: "object" as const,
    properties: {
      nombre_indicador: {
        type: "string",
        description:
          "El nombre del indicador tal como aparece en la fotografía del plan. Se busca por coincidencia parcial.",
      },
    },
    required: ["nombre_indicador"],
  },
};

/** Cuánto texto se le entrega por documento. */
const TOPE_POR_DOCUMENTO = 12_000;

function parseRutas(raw: string | null): string[] {
  if (!raw?.trim()) return [];
  const t = raw.trim();
  if (t.startsWith("[")) {
    try {
      const p = JSON.parse(t);
      if (Array.isArray(p)) return p.filter((s): s is string => typeof s === "string" && !!s.trim());
    } catch {
      /* texto suelto */
    }
  }
  return [t];
}

export async function leerEvidencia(nombreIndicador: string): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const busqueda = nombreIndicador.trim().slice(0, 120);

  const { data: indicadores } = await supabase
    .from("area_contributions")
    .select("id,indicador_area")
    .ilike("indicador_area", `%${busqueda}%`)
    .eq("active", true)
    .limit(3);

  if (!indicadores?.length) {
    return `No se encontró ningún indicador que coincida con "${busqueda}".`;
  }

  const partes: string[] = [];

  for (const ind of indicadores as { id: string; indicador_area: string }[]) {
    const { data: reportes } = await supabase
      .from("progress_updates")
      .select("evidence_path,evidence_link,period_end")
      .eq("contribution_id", ind.id)
      .order("period_end", { ascending: false });

    const rutas = (reportes ?? []).flatMap((r) => parseRutas(r.evidence_path as string | null));
    const enlaces = (reportes ?? []).flatMap((r) => parseRutas(r.evidence_link as string | null));

    partes.push(`## ${ind.indicador_area}`);

    if (rutas.length === 0 && enlaces.length === 0) {
      partes.push("Este indicador no tiene ninguna evidencia adjunta.\n");
      continue;
    }

    if (enlaces.length > 0) {
      partes.push(
        `Tiene ${enlaces.length} enlace(s) a SharePoint. Su contenido NO se puede leer: ` +
          `están detrás de la autenticación de Microsoft. Destinos: ${enlaces.join(", ")}\n`,
      );
    }

    if (rutas.length > 0) {
      const { data: textos } = await supabase
        .from("evidencia_texto")
        .select("ruta,nombre,markdown,estado,motivo")
        .in("ruta", rutas);

      const porRuta = new Map((textos ?? []).map((t) => [t.ruta as string, t]));

      for (const ruta of rutas) {
        const t = porRuta.get(ruta);
        const nombre = (t?.nombre as string) ?? ruta.split("/").pop() ?? ruta;

        if (!t) {
          partes.push(
            `### ${nombre}\nEste archivo todavía no se ha convertido a texto, así que no se puede leer su contenido.\n`,
          );
        } else if (t.estado !== "listo" || !t.markdown) {
          partes.push(`### ${nombre}\nNo se pudo leer: ${t.motivo ?? "motivo desconocido"}\n`);
        } else {
          const md = t.markdown as string;
          const recortado = md.length > TOPE_POR_DOCUMENTO;
          partes.push(
            `### ${nombre}\n${md.slice(0, TOPE_POR_DOCUMENTO)}` +
              (recortado ? `\n\n[…documento recortado: son ${md.length} caracteres en total]` : "") +
              "\n",
          );
        }
      }
    }
  }

  return partes.join("\n");
}
