"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, CircleCheck } from "lucide-react";

import { createSupabaseBrowserClient } from "@/server/supabase/client";

/**
 * Dominios institucionales aceptados.
 *
 * Esta lista es SOLO para dar un mensaje claro antes de enviar. El candado
 * de verdad es un trigger sobre `auth.users` en la base: si aquí se olvidara
 * un dominio nuevo, el registro fallaría con el error de la base — molesto,
 * pero nunca inseguro. Al revés sería lo grave.
 */
const DOMINIOS = ["uniminuto.edu", "uniminuto.edu.co"];

export function RegisterForm() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [pending, startTransition] = useTransition();

  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  const dominioOk = DOMINIOS.includes(correo.split("@")[1]?.toLowerCase() ?? "");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (nombre.trim().length < 3) return setError("Escribe tu nombre completo.");
    if (!dominioOk) {
      return setError("Usa tu correo institucional @uniminuto.edu.");
    }
    if (clave.length < 8) return setError("La contraseña necesita al menos 8 caracteres.");
    if (clave !== clave2) return setError("Las dos contraseñas no coinciden.");

    startTransition(async () => {
      const { error: e1 } = await supabase.auth.signUp({
        email: correo.trim(),
        password: clave,
        options: { data: { full_name: nombre.trim() } },
      });

      if (e1) {
        // Cuando el trigger de dominio rechaza, Supabase devuelve un error
        // genérico que no le dice nada a quien lo lee.
        const esDominio = /database error saving new user/i.test(e1.message);
        setError(
          esDominio
            ? "Esta plataforma es de uso exclusivo institucional. Regístrate con tu correo @uniminuto.edu."
            : e1.message,
        );
        return;
      }
      setListo(true);
    });
  }

  if (listo) {
    return (
      <div className="border-t-[3px] border-ok bg-layer p-5">
        <div className="flex items-start gap-3">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden="true" />
          <div>
            <div className="text-sm font-semibold">Solicitud enviada</div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-tx-2">
              Tu cuenta quedó creada pero <b className="font-semibold">todavía no tiene acceso</b>.
              Un administrador de la Vicerrectoría debe aprobarla y asignarte tu área; hasta
              entonces no verás indicadores.
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-tx-2">
              Si es urgente, escríbele directamente a la Vicerrectoría Académica en vez de esperar.
            </p>
          </div>
        </div>
        <Link
          href="/login"
          className="mt-5 inline-flex h-10 items-center bg-azul px-5 text-sm text-white hover:bg-azul-claro"
        >
          Ir a iniciar sesión
        </Link>
      </div>
    );
  }

  const campo =
    "mt-1.5 h-10 w-full border-0 border-b border-border-strong bg-layer-2 px-3 text-sm focus:border-azul focus:outline-none";

  return (
    <form onSubmit={onSubmit} className="border-t-[3px] border-amarillo bg-layer p-5">
      <div>
        <label htmlFor="nombre" className="block text-sm font-medium">
          Nombre completo
        </label>
        <input
          id="nombre"
          autoComplete="name"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          className={campo}
        />
      </div>

      <div className="mt-4">
        <label htmlFor="correo" className="block text-sm font-medium">
          Correo institucional
        </label>
        <input
          id="correo"
          type="email"
          autoComplete="email"
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
          placeholder="nombre@uniminuto.edu"
          className={campo}
        />
        {correo && !dominioOk ? (
          <p className="mt-1.5 text-xs text-warn-tx">
            Solo se aceptan correos @uniminuto.edu
          </p>
        ) : null}
      </div>

      <div className="mt-4">
        <label htmlFor="clave" className="block text-sm font-medium">
          Contraseña
        </label>
        <input
          id="clave"
          type="password"
          autoComplete="new-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          className={campo}
        />
        <p className="mt-1.5 text-xs text-tx-3">Mínimo 8 caracteres.</p>
      </div>

      <div className="mt-4">
        <label htmlFor="clave2" className="block text-sm font-medium">
          Repite la contraseña
        </label>
        <input
          id="clave2"
          type="password"
          autoComplete="new-password"
          value={clave2}
          onChange={(e) => setClave2(e.target.value)}
          className={campo}
        />
      </div>

      {error ? (
        <div role="alert" className="mt-4 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}

      {/*
        Se dice ANTES de enviar, no después: crear la cuenta no da acceso.
        Descubrirlo al iniciar sesión y encontrar una pantalla vacía es la
        forma más rápida de generar una llamada preguntando qué pasó.
      */}
      <p className="mt-4 text-xs leading-relaxed text-tx-3">
        Al registrarte, tu cuenta queda <b className="font-medium">pendiente de aprobación</b>. Un
        administrador debe asignarte un área antes de que puedas reportar.
      </p>

      <button
        type="submit"
        disabled={pending}
        className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 bg-azul text-sm font-semibold text-white hover:bg-azul-claro disabled:opacity-50"
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        Solicitar acceso
      </button>
    </form>
  );
}
