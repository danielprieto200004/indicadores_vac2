import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Cliente con la CLAVE DE SERVICIO.
 *
 * Se salta RLS por diseño: con esta clave se puede leer y borrar cualquier
 * fila de la plataforma, sin importar quién esté autenticado. Solo existe
 * para una cosa que la API normal no puede hacer —eliminar una cuenta de
 * `auth.users`— y no debe usarse para nada más: cualquier otra operación
 * tiene que pasar por el cliente de sesión, para que RLS siga siendo una
 * segunda barrera.
 *
 * `server-only` hace que la compilación FALLE si alguien lo importa desde un
 * componente de cliente. Sin eso, un import descuidado publicaría la clave
 * en el paquete del navegador.
 *
 * Quien llame a esto DEBE haber comprobado el rol antes. Esa comprobación no
 * está aquí a propósito: mezclarla escondería que el candado es obligación
 * de quien la usa.
 */
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY para operaciones administrativas");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
