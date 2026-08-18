import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/server/supabase/server";
import { getSession } from "@/server/auth/session";
import { canAccessArea } from "@/server/auth/guards";

/**
 * Descarga de evidencias.
 *
 * La ruta equivalente de la plataforma anterior NO comprueba nada: firma la URL
 * y redirige, confiando en que las policies de Supabase Storage filtren. Eso
 * funciona hoy, pero deja de funcionar en cuanto las evidencias se muden a
 * Azure Blob, que no tiene RLS. Entonces sería un punto abierto: cualquier
 * usuario con sesión podría descargar la evidencia de cualquier área con solo
 * conocer la ruta.
 *
 * Aquí la comprobación es explícita y no depende del almacenamiento.
 *
 * Las rutas siempre empiezan por el identificador del área:
 *    {areaId}/{indicadorId}/{periodoId}/{archivo}   ← formato nuevo
 *    {areaId}/{updateId}/{archivo}                  ← formato anterior
 * Ambos sirven, porque lo único que se necesita es el primer segmento.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  if (session.role === "pending") {
    return NextResponse.json({ error: "Cuenta pendiente de aprobación" }, { status: 403 });
  }

  const { path } = await params;
  const segments = path ?? [];
  const objectPath = segments.join("/");

  if (!objectPath || segments.some((s) => s === ".." || s === ".")) {
    return NextResponse.json({ error: "Ruta inválida" }, { status: 400 });
  }

  const areaId = segments[0];
  if (!areaId || !canAccessArea(session, areaId)) {
    // 404 y no 403: un 403 confirmaría que el archivo existe.
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage.from("evidence").createSignedUrl(objectPath, 60);

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }

  return NextResponse.redirect(data.signedUrl);
}
