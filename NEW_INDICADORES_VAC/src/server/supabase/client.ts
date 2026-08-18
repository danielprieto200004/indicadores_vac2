"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Cliente Supabase para el navegador. Solo se usa para autenticación. */
export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    throw new Error("Faltan variables NEXT_PUBLIC_SUPABASE_* en .env.local");
  }
  return createBrowserClient(url, anon);
}
