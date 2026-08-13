import { NextRequest, NextResponse } from "next/server";

import { createSupabaseMiddlewareClient } from "@/lib/supabase/middleware";

type Role = "pending" | "member" | "admin";

/**
 * Dominios institucionales con acceso a la plataforma.
 *
 * Duplica a propósito la lista de `dominios_permitidos` (migración 019). Aquel
 * trigger impide CREAR una cuenta con otro dominio; esto impide USARLA si ya
 * existiera — por ejemplo una creada antes de la restricción, o una invitada a
 * mano desde el panel de Supabase, que se salta el registro.
 *
 * La comprobación vive en el servidor, no en un componente de React: en el
 * navegador sería un mensaje de error, no un candado.
 */
const DOMINIOS_INSTITUCIONALES = ["uniminuto.edu", "uniminuto.edu.co"];

function esCorreoInstitucional(email: string | undefined): boolean {
  const dominio = email?.split("@")[1]?.toLowerCase();
  return dominio !== undefined && DOMINIOS_INSTITUCIONALES.includes(dominio);
}

export async function middleware(req: NextRequest) {
  const { supabase, res } = createSupabaseMiddlewareClient(req);

  // Mantener sesión refrescada
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = req.nextUrl.pathname;

  const isApp = path.startsWith("/app");
  if (!isApp) return res;

  if (!user) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  // Sesión válida pero correo no institucional: se cierra la sesión y se
  // devuelve al login con el motivo. No basta con redirigir — mientras la
  // cookie siga viva, el usuario podría llamar Server Actions directamente.
  if (!esCorreoInstitucional(user.email)) {
    await supabase.auth.signOut();
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("error", "dominio");
    return NextResponse.redirect(url);
  }

  // Perfil/rol (RLS: el usuario solo debe poder leer su propio profile)
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role: Role = (profile?.role as Role) ?? "pending";
  const roleResolved = !error;

  // Si la tabla aún no existe o no hay perfil, enviamos a pending como fallback.
  const isAdminRoute = path.startsWith("/app/admin");
  const isPendingRoute = path.startsWith("/app/pending");

  if (!roleResolved) {
    if (isAdminRoute) {
      const url = req.nextUrl.clone();
      url.pathname = "/app";
      return NextResponse.redirect(url);
    }
    return res;
  }

  if (role === "pending" && !isPendingRoute) {
    const url = req.nextUrl.clone();
    url.pathname = "/app/pending";
    return NextResponse.redirect(url);
  }

  if (role !== "admin" && isAdminRoute) {
    const url = req.nextUrl.clone();
    url.pathname = "/app";
    return NextResponse.redirect(url);
  }

  return res;
}

export const config = {
  matcher: ["/app/:path*"],
};

