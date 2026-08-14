import "server-only";

/**
 * FOTOGRAFÍA DEL PLAN EN MARKDOWN.
 *
 * Todo lo que el asistente puede saber sale de aquí. No tiene acceso a la
 * base de datos ni herramientas para consultarla: recibe este texto y
 * responde sobre él. Eso hace que sea imposible que invente un dato que no
 * esté, y que cualquier respuesta se pueda verificar leyendo este mismo
 * texto.
 *
 * Se arma en MARKDOWN y no en JSON a propósito. Un JSON de 118 objetos
 * anidados gasta el doble de unidades en llaves y comillas, y los modelos
 * leen peor una estructura profunda que una tabla plana con encabezados.
 *
 * El texto es ESTABLE entre preguntas —solo cambia cuando alguien reporta—,
 * así que se envía en un bloque con caché: a partir de la segunda pregunta
 * del mismo periodo, esa parte cuesta una décima parte.
 */

import { listIndicators } from "@/server/repositories/indicators";
import { listObjectives } from "@/server/repositories/objectives";
import { getOpenPeriod } from "@/server/repositories/periods";
import { shortNameFor } from "@/lib/objective-names";
import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Profile } from "@/server/domain";

const pct = (n: number | null) => (n === null ? "sin reporte" : `${Math.round(n)}%`);

/** Une varias líneas quitando las vacías, para no gastar unidades en aire. */
const bloque = (...lineas: (string | false | null | undefined)[]) =>
  lineas.filter(Boolean).join("\n");

export async function buildPlanContext(profile: Profile): Promise<{
  markdown: string;
  indicatorCount: number;
}> {
  const vistaAdmin: Profile = { ...profile, role: "admin" };

  const [indicators, objectives, period] = await Promise.all([
    listIndicators(vistaAdmin, {}),
    listObjectives(vistaAdmin, {}),
    getOpenPeriod(),
  ]);

  // Quién reportó cada avance. Es la mitad de las preguntas que el usuario
  // quiere hacer («¿qué reportó Patricia?»), y no viene en `listIndicators`.
  const supabase = await createSupabaseServerClient();
  const { data: autores } = await supabase
    .from("progress_updates")
    .select("contribution_id,created_at,profiles!progress_updates_created_by_fkey(full_name)")
    .order("created_at", { ascending: false });

  const autorPorIndicador = new Map<string, string>();
  for (const raw of ((autores ?? []) as unknown[]) ) {
    const r = raw as Record<string, unknown>;
    const p = r.profiles as { full_name: string | null } | { full_name: string | null }[] | null;
    const nombre = (Array.isArray(p) ? p[0] : p)?.full_name;
    const id = r.contribution_id as string;
    if (nombre && !autorPorIndicador.has(id)) autorPorIndicador.set(id, nombre);
  }

  const indiceObjetivo = new Map(objectives.map((o, i) => [o.id, i]));
  const conReporte = indicators.filter((i) => i.latest);
  const promedio =
    conReporte.length > 0
      ? Math.round(conReporte.reduce((s, i) => s + i.latest!.percent, 0) / conReporte.length)
      : null;

  /* ------------------------------ encabezado ---------------------------- */
  const partes: string[] = [];

  partes.push(
    bloque(
      "# Plan de desarrollo · Vicerrectoría Académica · Rectoría Bogotá",
      "",
      `- Trimestre abierto: ${period ? period.label : "ninguno"}`,
      `- Indicadores: ${indicators.length} (${conReporte.length} con reporte, ${indicators.length - conReporte.length} sin ningún reporte)`,
      `- Avance promedio de los que reportaron: ${pct(promedio)}`,
      "- Semáforo: verde 80% o más · naranja entre 40 y 79 · rojo por debajo de 40",
    ),
  );

  /* ------------------------------ objetivos ----------------------------- */
  partes.push("\n## Objetivos macro\n");

  objectives.forEach((o, idx) => {
    const suyos = indicators.filter((i) => i.objectiveId === o.id);
    const rep = suyos.filter((i) => i.latest);
    const avg =
      rep.length > 0
        ? Math.round(rep.reduce((s, i) => s + i.latest!.percent, 0) / rep.length)
        : null;

    partes.push(
      bloque(
        `### ${idx + 1}. ${shortNameFor(o.title)}`,
        `- Enunciado: ${o.title}`,
        `- Se mide con: ${o.measure}`,
        o.responsibleText && `- Responsable: ${o.responsibleText}`,
        `- Avance: ${pct(avg)} · ${suyos.length} indicadores · ${suyos.length - rep.length} sin reportar`,
        "",
      ),
    );
  });

  /* -------------------------------- áreas ------------------------------- */
  const nombresArea = [...new Set(indicators.map((i) => i.area?.name).filter(Boolean))] as string[];

  partes.push("\n## Áreas\n");
  partes.push("| Área | Indicadores | Con reporte | Avance |");
  partes.push("|---|---|---|---|");

  for (const nombre of nombresArea.sort()) {
    const suyos = indicators.filter((i) => i.area?.name === nombre);
    const rep = suyos.filter((i) => i.latest);
    const avg =
      rep.length > 0
        ? Math.round(rep.reduce((s, i) => s + i.latest!.percent, 0) / rep.length)
        : null;
    partes.push(`| ${nombre} | ${suyos.length} | ${rep.length} | ${pct(avg)} |`);
  }

  /* ----------------------------- indicadores ---------------------------- */
  //
  // Uno por bloque, con su observación completa. La observación es lo que
  // convierte «va en 45%» en algo que se puede explicar, y es justamente lo
  // que el usuario quiere preguntar.
  partes.push("\n## Indicadores en detalle\n");

  for (const i of indicators) {
    const idx = i.objectiveId ? indiceObjetivo.get(i.objectiveId) : undefined;
    const l = i.latest;
    const autor = autorPorIndicador.get(i.id);

    partes.push(
      bloque(
        `### ${i.name}`,
        `- Área: ${i.area?.name ?? "sin área"}`,
        `- Objetivo macro: ${idx !== undefined ? `${idx + 1}. ${shortNameFor(objectives[idx].title)}` : "ninguno (indicador propio del área)"}`,
        i.target !== null
          ? `- Meta: ${i.target}${i.targetDescription ? ` ${i.targetDescription}` : ""}`
          : "- Meta: sin meta numérica",
        // «SÍ REPORTÓ» explícito incluso cuando el avance es 0. Un 0% a secas
        // se confunde con la ausencia de reporte, y el asistente ya cometió
        // ese error: dijo que un indicador «no había reportado nada» cuando
        // en realidad había reportado cero.
        l
          ? `- SÍ REPORTÓ: ${pct(l.percent)}${l.value !== null ? ` (valor ${l.value})` : ""} en ${l.period?.label ?? "fecha desconocida"}`
          : "- NUNCA HA REPORTADO (no existe ningún reporte para este indicador)",
        autor && `- Reportado por: ${autor}`,
        l?.comment && `- Observación: ${l.comment}`,
        l && `- Evidencia: ${l.evidence.length > 0 ? `${l.evidence.length} adjunta(s)` : "NINGUNA"}`,
        "",
      ),
    );
  }

  return { markdown: partes.join("\n"), indicatorCount: indicators.length };
}
