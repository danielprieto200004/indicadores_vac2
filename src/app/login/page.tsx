import Link from "next/link";

import { LoginForm } from "@/components/auth/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function asSearch(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s.length ? s : null;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await searchParams) ?? {};
  const next = asSearch(sp.next) ?? "/app";
  // El middleware manda aquí con ?error=dominio tras cerrar la sesión de un
  // correo no institucional.
  const rechazadoPorDominio = asSearch(sp.error) === "dominio";

  return (
    <main className="min-h-dvh bg-muted/30">
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl items-center justify-center px-6 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <div className="text-2xl font-semibold tracking-tight">Indicadores VAC</div>
            <div className="mt-1 text-sm text-muted-foreground">
              Inicia sesión para continuar
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Iniciar sesión</CardTitle>
              <CardDescription>Accede con tu correo institucional.</CardDescription>
            </CardHeader>
            <CardContent>
              {rechazadoPorDominio ? (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
                >
                  <div className="font-medium">Cuenta no institucional</div>
                  <p className="mt-1 text-muted-foreground">
                    Esta plataforma es de uso exclusivo para la comunidad UNIMINUTO.
                    Inicia sesión con tu correo <strong>@uniminuto.edu</strong>.
                  </p>
                </div>
              ) : null}
              <LoginForm next={next} />
              <div className="mt-4 text-center text-sm text-muted-foreground">
                ¿No tienes cuenta?{" "}
                <Link href="/register" className="font-medium text-foreground underline underline-offset-4">
                  Regístrate
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}

