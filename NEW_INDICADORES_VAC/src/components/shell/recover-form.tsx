"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, MailCheck, ArrowLeft } from "lucide-react";

import { createSupabaseBrowserClient } from "@/server/supabase/client";

/**
 * Recuperación de contraseña por código de 6 dígitos.
 *
 * Se usa código y no enlace porque los filtros de correo institucionales
 * abren los enlaces de los mensajes para revisarlos, y al hacerlo consumen
 * el enlace de un solo uso: el usuario recibe el correo, hace clic y se
 * encuentra con que ya expiró. Un código no se puede «gastar» al ser leído.
 * Es la misma decisión que ya se había tomado en la plataforma anterior.
 *
 * Va en DOS PASOS separados y no en un formulario con tres modos: cada
 * pantalla pide una sola cosa y dice qué sigue.
 */
export function RecoverForm() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [pending, startTransition] = useTransition();

  const [paso, setPaso] = useState<1 | 2>(1);
  const [correo, setCorreo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [error, setError] = useState<string | null>(null);

  const campo =
    "mt-1.5 h-10 w-full border-0 border-b border-border-strong bg-layer-2 px-3 text-sm focus:border-azul focus:outline-none";

  function pedirCodigo(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!correo.includes("@")) return setError("Escribe tu correo institucional.");

    startTransition(async () => {
      const { error: e1 } = await supabase.auth.resetPasswordForEmail(correo.trim());
      // No se distingue «el correo no existe» de «se envió»: decirlo
      // permitiría averiguar quién tiene cuenta probando direcciones.
      if (e1 && !/rate limit/i.test(e1.message)) {
        setError(e1.message);
        return;
      }
      if (e1) {
        setError("Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.");
        return;
      }
      setPaso(2);
    });
  }

  function cambiarClave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (codigo.trim().length < 6) return setError("El código tiene 6 dígitos.");
    if (clave.length < 8) return setError("La nueva contraseña necesita al menos 8 caracteres.");
    if (clave !== clave2) return setError("Las dos contraseñas no coinciden.");

    startTransition(async () => {
      const { error: e1 } = await supabase.auth.verifyOtp({
        email: correo.trim(),
        token: codigo.trim(),
        type: "recovery",
      });
      if (e1) {
        setError(
          /expired|invalid/i.test(e1.message)
            ? "El código no es válido o ya venció. Pide uno nuevo."
            : e1.message,
        );
        return;
      }

      const { error: e2 } = await supabase.auth.updateUser({ password: clave });
      if (e2) {
        setError(e2.message);
        return;
      }

      router.replace("/");
      router.refresh();
    });
  }

  /* ------------------------------ paso 1 ------------------------------- */
  if (paso === 1) {
    return (
      <form onSubmit={pedirCodigo} className="border-t-[3px] border-amarillo bg-layer p-5">
        <label htmlFor="correo" className="block text-sm font-medium">
          Correo institucional
        </label>
        <p className="mt-0.5 text-xs text-tx-3">Te enviaremos un código de 6 dígitos.</p>
        <input
          id="correo"
          type="email"
          autoComplete="email"
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
          placeholder="nombre@uniminuto.edu"
          className={campo}
        />

        {error ? (
          <div role="alert" className="mt-4 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 bg-azul text-sm font-semibold text-white hover:bg-azul-claro disabled:opacity-50"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          Enviar código
        </button>

        <Link
          href="/login"
          className="mt-4 flex items-center justify-center gap-1.5 text-[13px] text-azul-claro hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Volver a iniciar sesión
        </Link>
      </form>
    );
  }

  /* ------------------------------ paso 2 ------------------------------- */
  return (
    <form onSubmit={cambiarClave} className="border-t-[3px] border-amarillo bg-layer p-5">
      <div className="mb-4 flex items-start gap-2.5 border-l-2 border-azul bg-azul-wash p-3 text-[13px] text-azul">
        <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div>
          Si <b className="font-semibold">{correo}</b> tiene una cuenta, le llegó un código.
          Revisa también la carpeta de no deseados.
        </div>
      </div>

      <label htmlFor="codigo" className="block text-sm font-medium">
        Código de 6 dígitos
      </label>
      <input
        id="codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={codigo}
        onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
        className={`${campo} text-center text-lg tracking-[.5em]`}
        placeholder="······"
      />

      <div className="mt-4">
        <label htmlFor="nueva" className="block text-sm font-medium">
          Nueva contraseña
        </label>
        <input
          id="nueva"
          type="password"
          autoComplete="new-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          className={campo}
        />
        <p className="mt-1.5 text-xs text-tx-3">Mínimo 8 caracteres.</p>
      </div>

      <div className="mt-4">
        <label htmlFor="nueva2" className="block text-sm font-medium">
          Repite la nueva contraseña
        </label>
        <input
          id="nueva2"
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

      <button
        type="submit"
        disabled={pending}
        className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 bg-azul text-sm font-semibold text-white hover:bg-azul-claro disabled:opacity-50"
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        Cambiar contraseña y entrar
      </button>

      <button
        type="button"
        onClick={() => {
          setPaso(1);
          setCodigo("");
          setError(null);
        }}
        className="mt-4 w-full text-[13px] text-azul-claro hover:underline"
      >
        No me llegó · pedir otro código
      </button>
    </form>
  );
}
