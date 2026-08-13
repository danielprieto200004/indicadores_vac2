import { Clock } from "lucide-react";

import { requireUser } from "@/server/auth/guards";

export const metadata = { title: "Cuenta pendiente" };

export default async function PendientePage() {
  const profile = await requireUser();

  return (
    <main id="contenido" className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md text-center">
        <span className="mx-auto mb-5 grid size-12 place-items-center bg-warn-bg text-warn-tx">
          <Clock className="size-6" aria-hidden="true" />
        </span>
        <h1 className="text-lg font-semibold">Tu cuenta está en revisión</h1>
        <p className="mt-2 text-sm text-tx-2">
          Registramos <b className="text-tx">{profile.email}</b>. Un administrador debe asignarte
          un área antes de que puedas reportar indicadores.
        </p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button
            type="submit"
            className="h-9 border-b border-border-strong bg-layer-2 px-4 text-sm"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    </main>
  );
}
