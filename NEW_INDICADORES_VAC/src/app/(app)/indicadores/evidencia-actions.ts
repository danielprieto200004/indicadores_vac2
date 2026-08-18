"use server";

import { createSupabaseServerClient } from "@/server/supabase/server";
import { assertAreaAccess, ForbiddenError } from "@/server/auth/guards";
import { extraerMarkdown } from "@/server/ai/extract";

export type ResultadoExtraccion = {
  ruta: string;
  nombre: string;
  estado: "listo" | "sin_texto" | "error";
  caracteres: number;
  motivo: string | null;
};

/**
 * Convierte una evidencia recién subida y guarda su texto.
 *
 * Se llama DESPUÉS de que el archivo llegó al almacenamiento, no antes: así
 * el archivo queda guardado aunque la conversión falle. Perder la evidencia
 * porque no se pudo leer sería el peor resultado posible.
 *
 * El área sale de la ruta —que empieza por el identificador del área— y se
 * comprueba contra el perfil. Sin eso, cualquiera podría pedir la conversión
 * de un archivo ajeno y leer su contenido en la respuesta.
 */
export async function extraerEvidencia(
  ruta: string,
  nombre: string,
): Promise<ResultadoExtraccion> {
  const areaId = ruta.split("/")[0];
  if (!areaId) throw new ForbiddenError("Ruta de evidencia inválida");
  await assertAreaAccess(areaId);

  const supabase = await createSupabaseServerClient();

  const { data: archivo, error } = await supabase.storage.from("evidence").download(ruta);
  if (error || !archivo) {
    return {
      ruta,
      nombre,
      estado: "error",
      caracteres: 0,
      motivo: "No se encontró el archivo en el almacenamiento.",
    };
  }

  const extraccion = await extraerMarkdown(await archivo.arrayBuffer(), nombre);

  await supabase.from("evidencia_texto").upsert(
    {
      ruta,
      nombre,
      markdown: extraccion.markdown,
      caracteres: extraccion.caracteres,
      estado: extraccion.estado,
      motivo: extraccion.motivo,
      extraido_en: new Date().toISOString(),
    },
    { onConflict: "ruta" },
  );

  return {
    ruta,
    nombre,
    estado: extraccion.estado,
    caracteres: extraccion.caracteres,
    motivo: extraccion.motivo,
  };
}
