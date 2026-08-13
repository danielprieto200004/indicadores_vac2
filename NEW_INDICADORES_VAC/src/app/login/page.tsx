import { LoginForm } from "@/components/shell/login-form";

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

  return (
    <main id="contenido" className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex items-center gap-2.5">
          <span className="grid size-9 place-items-center bg-azul text-xs font-bold text-white">
            U
          </span>
          <div>
            <div className="text-base font-semibold">Indicadores VAC</div>
            <div className="text-xs text-tx-2">Vicerrectoría Académica</div>
          </div>
        </div>

        <div className="border-t-[3px] border-amarillo bg-layer p-5">
          <LoginForm next={next} />
        </div>

        <p className="mt-5 text-center text-xs text-tx-3">
          ¿Problemas para entrar? Comunícate con la Vicerrectoría Académica.
        </p>
      </div>
    </main>
  );
}
