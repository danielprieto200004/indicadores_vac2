import { CircleCheck } from "lucide-react";

import { requireAdmin } from "@/server/auth/guards";
import { listUsers } from "@/server/repositories/users";
import { listAreas } from "@/server/repositories/areas";
import { UserRow } from "@/components/usuarios/user-row";
import { Cell, Grid, SectionBar } from "@/components/ui/bits";

export const metadata = { title: "Usuarios" };

export default async function UsuariosPage() {
  const admin = await requireAdmin();
  const [usuarios, areas] = await Promise.all([listUsers(), listAreas()]);

  const pendientes = usuarios.filter((u) => u.role === "pending");
  const activos = usuarios.filter((u) => u.role !== "pending");
  const opcionesArea = areas.map((a) => ({ id: a.id, name: a.name }));

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Gestión</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Usuarios</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          Solo pueden registrarse correos institucionales. Una cuenta nueva queda pendiente y no ve
          nada hasta que la apruebes asignándole un área.
        </p>
      </div>

      {/*
        Las pendientes van arriba y con su propio encabezado. Es la única
        parte de esta pantalla que corresponde a alguien esperando: una
        cuenta sin aprobar es una persona que no puede trabajar.
      */}
      {pendientes.length > 0 ? (
        <>
          <SectionBar title="Esperando aprobación" hint={`${pendientes.length}`} />
          <Grid className="grid-cols-1">
            {pendientes.map((u) => (
              <UserRow key={u.id} user={u} areas={opcionesArea} esYo={u.id === admin.id} />
            ))}
          </Grid>
        </>
      ) : (
        <Cell className="flex items-center gap-3 border-t border-border text-sm text-tx-2">
          <CircleCheck className="size-5 shrink-0 text-ok" aria-hidden="true" />
          No hay cuentas esperando aprobación.
        </Cell>
      )}

      <SectionBar title="Cuentas activas" hint={`${activos.length}`} />
      <Grid className="grid-cols-1">
        {activos.map((u) => (
          <UserRow key={u.id} user={u} areas={opcionesArea} esYo={u.id === admin.id} />
        ))}
      </Grid>

      <div className="px-6 py-8 text-xs text-tx-3">
        La <b className="font-medium">estrella</b> marca el área principal: es la que se usa por
        defecto al reportar y la que aparece en el encabezado de esa persona. Suspender una cuenta
        la devuelve a pendiente sin borrar nada, y es preferible a eliminarla cuando alguien sale
        temporalmente.
      </div>
    </>
  );
}
