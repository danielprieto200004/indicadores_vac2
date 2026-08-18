import { requireAdmin } from "@/server/auth/guards";
import { cargarFoto, avanceDe, conReporte, valorMeta } from "@/server/consultas/datos";

/**
 * EXPORTACIÓN DEL PLAN EN MARKDOWN.
 *
 * Descarga un archivo con el estado completo y, arriba, instrucciones para
 * que cualquier modelo lo lea bien.
 *
 * Es mejor que tener la IA dentro de la plataforma: no hay clave que
 * mantener, no se paga por consulta, y quien exporta decide qué servicio lo
 * lee y cuándo. La información sale solo cuando alguien lo decide, no en
 * cada pregunta.
 *
 * Las instrucciones de arriba no son adorno. Son las mismas reglas que
 * costó descubrir cuando el asistente de IA vivía aquí: distinguir «reportó
 * 0%» de «no reportó», no combinar cifras de líneas distintas y no volver
 * precisas las expresiones de tiempo. Sin ellas, cualquier modelo comete
 * esos tres errores.
 */

const INSTRUCCIONES = `<!--
INSTRUCCIONES PARA QUIEN LEA ESTE ARCHIVO (persona o modelo de lenguaje)

Este documento es la fotografía del plan de desarrollo de la Vicerrectoría
Académica de UNIMINUTO, Rectoría Bogotá. Responde sobre él con estas reglas:

1. Usa SOLO lo que está aquí. Si algo no aparece, di «eso no está en los
   datos». No completes con supuestos.

2. NO CONFUNDAS «reportó 0%» con «no reportó»:
   · «SÍ REPORTÓ: 0%» significa que el área entregó su informe y el avance
     es cero. Se sabe cómo va: mal.
   · «NUNCA HA REPORTADO» significa que no hay informe. NO se sabe cómo va.
   Son cosas distintas y confundirlas cambia la conclusión.

3. NO COMBINES NÚMEROS DE LÍNEAS DISTINTAS. El avance es siempre valor
   sobre meta, y ambas cifras salen del mismo indicador. Los números que
   aparecen dentro de una observación pertenecen a esa observación: no son
   metas ni denominadores.

4. NO VUELVAS PRECISAS LAS EXPRESIONES DE TIEMPO. Si una observación dice
   «primer semestre», no escribas «Q1». El único trimestre que puedes
   nombrar es el de la línea «SÍ REPORTÓ».

5. Un área con pocos reportes puede mostrar un promedio alto que no
   significa nada. Cuando eso importe, señálalo.

6. El avance promedio se calcula SOLO sobre indicadores con reporte. Los
   que nunca reportaron no entran en el promedio.

Semáforo: verde 80% o más · naranja entre 40 y 79 · rojo por debajo de 40.
-->`;

export async function GET() {
  const profile = await requireAdmin();
  const foto = await cargarFoto(profile);

  const L: string[] = [INSTRUCCIONES, ""];
  const rep = conReporte(foto.indicadores);
  const sinReporte = foto.indicadores.length - rep.length;

  L.push("# Plan de desarrollo · Vicerrectoría Académica · Rectoría Bogotá");
  L.push("");
  L.push(`Generado el ${new Date().toLocaleDateString("es-CO", { dateStyle: "long" })}.`);
  L.push("");
  L.push(`- Trimestre abierto: ${foto.periodo?.label ?? "ninguno"}`);
  if (foto.diasParaCierre !== null) {
    L.push(
      `- ${foto.diasParaCierre >= 0 ? `Cierra en ${foto.diasParaCierre} días` : `El plazo venció hace ${-foto.diasParaCierre} días`}`,
    );
  }
  L.push(`- Indicadores: ${foto.indicadores.length}`);
  L.push(`- Con reporte: ${rep.length} · Nunca han reportado: ${sinReporte}`);
  L.push(`- Avance promedio de los que reportaron: ${avanceDe(foto.indicadores) ?? "—"}%`);
  L.push("");

  /* ------------------------------ objetivos ---------------------------- */
  L.push("## Objetivos macro");
  L.push("");
  for (const o of foto.objetivos) {
    const suyos = foto.indicadores.filter((i) => i.objetivoIdx === o.idx);
    const r = conReporte(suyos);
    L.push(`### ${o.idx + 1}. ${o.nombre}`);
    L.push("");
    L.push(`- Enunciado: ${o.titulo}`);
    L.push(`- Se mide con: ${o.medida}`);
    L.push(
      `- Avance: ${avanceDe(suyos) ?? "—"}% · ${suyos.length} indicadores · ${suyos.length - r.length} sin reportar nunca`,
    );
    L.push("");
  }

  /* -------------------------------- áreas ------------------------------ */
  L.push("## Áreas");
  L.push("");
  L.push("| Área | Indicadores | Con reporte | Avance |");
  L.push("|---|---|---|---|");
  for (const a of foto.areas) {
    const suyos = foto.indicadores.filter((i) => i.area === a);
    L.push(
      `| ${a} | ${suyos.length} | ${conReporte(suyos).length} | ${avanceDe(suyos) ?? "—"}% |`,
    );
  }
  L.push("");

  /* ----------------------------- indicadores --------------------------- */
  L.push("## Indicadores en detalle");
  L.push("");
  for (const i of foto.indicadores) {
    L.push(`### ${i.nombre}`);
    L.push("");
    L.push(`- Área: ${i.area}`);
    L.push(
      `- Objetivo macro: ${i.objetivoIdx !== null ? `${i.objetivoIdx + 1}. ${i.objetivo}` : "ninguno (indicador propio del área)"}`,
    );
    L.push(`- Meta: ${i.meta !== null ? `${i.meta}${i.metaDesc ? ` ${i.metaDesc}` : ""}` : "sin meta numérica"}`);
    L.push(
      i.porcentaje !== null
        ? `- SÍ REPORTÓ: ${i.porcentaje}% (${valorMeta(i)}) en ${i.periodo ?? "fecha desconocida"}`
        : "- NUNCA HA REPORTADO (no existe ningún reporte para este indicador)",
    );
    if (i.autor) L.push(`- Reportado por: ${i.autor}`);
    if (i.observacion) L.push(`- Observación: ${i.observacion}`);
    if (i.porcentaje !== null) {
      L.push(`- Evidencia: ${i.evidencias > 0 ? `${i.evidencias} adjunta(s)` : "NINGUNA"}`);
    }
    L.push("");
  }

  const cuerpo = L.join("\n");
  const fecha = new Date().toISOString().slice(0, 10);

  return new Response(cuerpo, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="indicadores-vac-${fecha}.md"`,
      "Cache-Control": "no-store",
    },
  });
}
