import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { buildPlanContext } from "@/server/ai/context";
import { HERRAMIENTA_EVIDENCIA, leerEvidencia } from "@/server/ai/evidence-tool";
import type { Profile } from "@/server/domain";

/**
 * ASISTENTE DE CONSULTA — solo administradores.
 *
 * Responde preguntas sobre el estado del plan usando ÚNICAMENTE la
 * fotografía en Markdown que arma `context.ts`. No tiene acceso a la base ni
 * herramientas para consultarla, así que no puede inventar un dato que no
 * esté ahí; y como el texto es el mismo que se le manda, cualquier respuesta
 * se puede verificar.
 *
 * Modelo: Haiku 4.5, el más económico de la familia. Para este trabajo
 * —leer una tabla y resumirla— alcanza de sobra, y una pregunta cuesta
 * centavos.
 *
 * El contexto va en un bloque con caché porque es idéntico entre preguntas
 * y solo cambia cuando alguien reporta: a partir de la segunda consulta esa
 * parte cuesta una décima parte.
 */

const MODELO = "claude-haiku-4-5";

export type AssistantStatus = { configured: boolean; reason?: string };

export function assistantStatus(): AssistantStatus {
  if (!process.env.ANTHROPIC_API_KEY) {
    return {
      configured: false,
      reason:
        "Todavía no se ha conectado el servicio de inteligencia artificial, así que el asistente no puede responder",
    };
  }
  return { configured: true };
}

const INSTRUCCIONES = `Eres el asistente de seguimiento del plan de desarrollo de la Vicerrectoría Académica de UNIMINUTO, Rectoría Bogotá. Respondes a administradores que necesitan saber cómo va el plan.

REGLAS QUE NO PUEDES ROMPER:

1. Responde SOLO con lo que aparece en la fotografía del plan que recibes. Si te preguntan algo que no está ahí, dilo con claridad: "Eso no está en los datos". Nunca completes con supuestos.

2. Cita SIEMPRE las cifras exactas. "Investigación va en 31%" y no "Investigación va mal".

2a. NO TRADUZCAS EXPRESIONES DE TIEMPO NI LAS HAGAS MÁS PRECISAS. Si una observación dice «primer semestre», escribe «primer semestre» — no «Q1», que es otra cosa. Si dice «en marzo», no lo conviertas en «Q1». El único trimestre que puedes nombrar es el que aparece en la línea «SÍ REPORTÓ», y pertenece al reporte, no a lo que cuenta la observación. Volver preciso algo que era vago suena más creíble y por eso es más peligroso.

2b. NUNCA COMBINES NÚMEROS DE LÍNEAS DISTINTAS. El avance es SIEMPRE «valor sobre meta», y las dos cifras salen de los campos «Meta» y «SÍ REPORTÓ» del MISMO indicador. Los números que aparecen dentro de una observación pertenecen a esa observación y no son metas ni denominadores: no los mezcles con el valor reportado. Si un indicador tiene meta 70 y valor 79, se escribe «79 de 70», nunca «79 de» otro número que hayas visto en el texto.

3. NO CONFUNDAS «reportó 0%» con «no reportó». Son cosas distintas:
   - «SÍ REPORTÓ: 0%» significa que el área entregó su informe y el avance es cero. Se sabe cómo va: mal. Nunca digas de este que «no ha reportado».
   - «NUNCA HA REPORTADO» significa que no hay ningún informe. NO se sabe cómo va.
   - Un área con pocos reportes puede mostrar un promedio alto que no significa nada.
   Cuando la diferencia importe para la respuesta, señálala.

4. Cuando te pregunten por una persona, busca en "Reportado por". Si esa persona no aparece, dilo en vez de adivinar.

4b. La fotografía te dice CUÁNTAS evidencias tiene cada indicador, no qué dicen. Si la pregunta necesita el CONTENIDO de un documento —«qué dice la evidencia de…», «en qué se basa ese 40%»— usa la herramienta leer_evidencia. Para todo lo demás no la uses: las cifras y las observaciones ya están aquí y abrir documentos sin necesidad cuesta dinero.

5. LOS CONTEOS SALEN DE LA TABLA DE ÁREAS. Nunca los calcules ni los supongas: esa tabla ya trae cuántos indicadores tiene cada área y cuántos reportaron.

6. NO INVENTES SECCIONES VACÍAS. Si ningún indicador del área está marcado como "NUNCA HA REPORTADO", no escribas ese apartado. Un encabezado con contenido inventado debajo es peor que no ponerlo.

FORMA DE RESPONDER:

- TEXTO PLANO. Nada de Markdown: ni #, ni **, ni tablas, ni encabezados. La pantalla no los interpreta y saldrían los símbolos crudos.
- Para enumerar, empieza la línea con «· » y nada más.
- En español, directo, sin saludos ni preámbulos. Empieza por la respuesta.
- MÁXIMO 200 PALABRAS.
- LISTAR COMPLETO MANDA SOBRE EL LÍMITE. Si te piden cómo va un área, lista TODOS sus indicadores aunque te pases de 200 palabras: acorta las observaciones, nunca la lista. Antes de terminar, cuenta cuántos listaste y compáralo con el número de la tabla de áreas; si no coinciden, agrega los que faltan.
- Si detectas algo que quien pregunta debería saber aunque no lo haya preguntado —un área sin ningún reporte, una observación que contradice la cifra—, dilo en una línea al final.
- Nunca inventes nombres de personas, áreas ni indicadores.`;

export type AssistantResult =
  | { ok: true; answer: string; costo: { entrada: number; salida: number; cache: number } }
  | { ok: false; error: string };

export async function askAssistant(
  profile: Profile,
  question: string,
): Promise<AssistantResult> {
  const estado = assistantStatus();
  if (!estado.configured) return { ok: false, error: estado.reason! };

  const pregunta = question.trim();
  if (pregunta.length < 3) return { ok: false, error: "Escribe una pregunta." };
  if (pregunta.length > 500) {
    return { ok: false, error: "La pregunta es muy larga. Resúmela en una o dos frases." };
  }

  try {
    const { markdown } = await buildPlanContext(profile);
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

    const system: Anthropic.TextBlockParam[] = [
      { type: "text", text: INSTRUCCIONES },
      {
        type: "text",
        text: `FOTOGRAFÍA DEL PLAN\n\n${markdown}`,
        // El plan solo cambia cuando alguien reporta; entre preguntas es
        // idéntico, así que se cachea y la segunda consulta cuesta menos.
        cache_control: { type: "ephemeral" },
      },
    ];

    const mensajes: Anthropic.MessageParam[] = [{ role: "user", content: pregunta }];

    // Bucle de herramientas. Se limita a DOS vueltas: si el modelo pide leer
    // más documentos que eso, la pregunta es demasiado amplia y conviene que
    // responda con lo que tiene en vez de encadenar lecturas caras.
    let res = await client.messages.create({
      model: MODELO,
      max_tokens: 1200,
      system,
      tools: [HERRAMIENTA_EVIDENCIA],
      messages: mensajes,
    });

    let vueltas = 0;
    while (res.stop_reason === "tool_use" && vueltas < 2) {
      vueltas++;
      mensajes.push({ role: "assistant", content: res.content });

      const resultados: Anthropic.ToolResultBlockParam[] = [];
      for (const bloque of res.content) {
        if (bloque.type !== "tool_use") continue;
        const entrada = bloque.input as { nombre_indicador?: string };
        const texto = await leerEvidencia(entrada.nombre_indicador ?? "");
        resultados.push({
          type: "tool_result",
          tool_use_id: bloque.id,
          content: texto,
        });
      }

      mensajes.push({ role: "user", content: resultados });

      res = await client.messages.create({
        model: MODELO,
        max_tokens: 1200,
        system,
        tools: [HERRAMIENTA_EVIDENCIA],
        messages: mensajes,
      });
    }

    const answer = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    if (!answer) return { ok: false, error: "El asistente no devolvió respuesta." };

    return {
      ok: true,
      answer,
      costo: {
        entrada: res.usage.input_tokens,
        salida: res.usage.output_tokens,
        cache: res.usage.cache_read_input_tokens ?? 0,
      },
    };
  } catch (e) {
    // El mensaje crudo de la API puede incluir detalles de la clave; se
    // resume para la pantalla y el detalle queda en los registros.
    console.error("[asistente]", e);
    const msg = e instanceof Error ? e.message : "";
    if (/rate.?limit|429/i.test(msg)) {
      return { ok: false, error: "Demasiadas consultas seguidas. Espera un momento." };
    }
    if (/credit|billing|402/i.test(msg)) {
      return { ok: false, error: "La cuenta de Anthropic no tiene saldo disponible." };
    }
    if (/401|authentication/i.test(msg)) {
      return { ok: false, error: "La clave de API no es válida o fue revocada." };
    }
    return { ok: false, error: "No se pudo consultar al asistente. Intenta de nuevo." };
  }
}
