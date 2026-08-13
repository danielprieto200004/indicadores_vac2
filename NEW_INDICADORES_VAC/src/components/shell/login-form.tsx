"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, LoaderCircle } from "lucide-react";

import { createSupabaseBrowserClient } from "@/server/supabase/client";

export function LoginForm({ next = "/" }: { next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      // No se revela si el correo existe o no.
      if (authError) {
        setError("Correo o contraseña incorrectos.");
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("No se pudo conectar. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  const field = "h-10 w-full border-0 border-b border-border-strong bg-layer-2 px-3 text-sm";

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-tx-2">
          Correo institucional
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          className={field}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nombre@uniminuto.edu"
          aria-describedby={error ? "login-error" : undefined}
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-tx-2">
          Contraseña
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          className={field}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby={error ? "login-error" : undefined}
        />
      </div>

      {error ? (
        <p
          id="login-error"
          role="alert"
          className="flex items-start gap-2 bg-danger-bg px-3 py-2 text-sm text-danger-tx"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="flex h-10 w-full items-center justify-center gap-2 bg-azul text-sm font-semibold text-white hover:bg-[#00234f] disabled:opacity-60"
      >
        {pending ? (
          <>
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Entrando…
          </>
        ) : (
          "Iniciar sesión"
        )}
      </button>
    </form>
  );
}
