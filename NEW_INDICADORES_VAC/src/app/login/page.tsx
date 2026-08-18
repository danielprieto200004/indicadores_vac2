import Link from "next/link";

import { LoginForm } from "@/components/shell/login-form";
import { AuthLayout } from "@/components/shell/auth-layout";

export const metadata = { title: "Iniciar sesión" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await searchParams) ?? {};
  const raw = typeof sp.next === "string" ? sp.next : "/";
  // Solo rutas internas: evita una redirección abierta hacia otro dominio.
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  const rechazadoPorDominio = sp.error === "dominio";

  return (
    <AuthLayout
      aside={
        <div className="mt-5 space-y-2.5 border-t border-border pt-5 text-center text-[13px] text-tx-2">
          <p>
            ¿Olvidaste tu contraseña?{" "}
            <Link href="/recuperar" className="font-medium text-azul-claro hover:underline">
              Recupérala aquí
            </Link>
          </p>
          <p>
            ¿Es tu primera vez aquí?{" "}
            <Link href="/registro" className="font-medium text-azul-claro hover:underline">
              Solicita acceso
            </Link>
          </p>
        </div>
      }
    >
      <h2 className="mb-1 text-[22px] font-normal">Iniciar sesión</h2>
      <p className="mb-5 text-[13px] text-tx-2">Con tu correo institucional.</p>

      {rechazadoPorDominio ? (
        <div
          role="alert"
          className="mb-4 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx"
        >
          <div className="font-semibold">Cuenta no institucional</div>
          <p className="mt-1">
            Esta plataforma es de uso exclusivo de la comunidad UNIMINUTO. Entra con tu correo{" "}
            <b className="font-semibold">@uniminuto.edu</b>.
          </p>
        </div>
      ) : null}

      <div className="border-t-[3px] border-amarillo bg-layer p-5">
        <LoginForm next={next} />
      </div>
    </AuthLayout>
  );
}
