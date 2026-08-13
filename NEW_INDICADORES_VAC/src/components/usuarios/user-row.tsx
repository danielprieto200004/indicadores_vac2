"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Star, X, Trash2, ShieldCheck } from "lucide-react";

import {
  aprobarUsuario,
  cambiarRol,
  agregarArea,
  quitarArea,
  marcarPrincipal,
  eliminarUsuario,
} from "@/app/(app)/usuarios/actions";
import type { ManagedUser } from "@/server/repositories/users";
import { formatDate } from "@/lib/utils";

type AreaOption = { id: string; name: string };

/**
 * Una cuenta.
 *
 * Las pendientes se muestran con el formulario de aprobación desplegado, no
 * detrás de un botón: aprobar es la única acción que importa en ese estado y
 * esconderla añade un clic a la tarea más frecuente de esta pantalla.
 */
export function UserRow({
  user,
  areas,
  esYo,
}: {
  user: ManagedUser;
  areas: AreaOption[];
  esYo: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);

  const sinAsignar = areas.filter((a) => !user.areas.some((ua) => ua.id === a.id));
  const [areaAprobacion, setAreaAprobacion] = useState(areas[0]?.id ?? "");
  const [rolAprobacion, setRolAprobacion] = useState<"member" | "admin">("member");
  const [areaNueva, setAreaNueva] = useState("");

  function ejecutar(fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error);
      else {
        setConfirmarBorrado(false);
        setAreaNueva("");
        router.refresh();
      }
    });
  }

  const control =
    "h-9 border-0 border-b border-border-strong bg-layer-2 px-2.5 text-sm focus:border-azul focus:outline-none";

  return (
    <div className="bg-layer p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{user.fullName ?? user.email ?? "Sin nombre"}</span>
            {user.role === "admin" ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-xl bg-azul-wash px-2 text-[11px] font-semibold text-azul">
                <ShieldCheck className="size-3" aria-hidden="true" />
                Administrador
              </span>
            ) : user.role === "pending" ? (
              <span className="inline-flex h-5 items-center rounded-xl bg-amarillo px-2 text-[11px] font-semibold text-azul">
                Esperando aprobación
              </span>
            ) : null}
            {esYo ? <span className="text-[11px] text-tx-3">(tú)</span> : null}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-tx-3">
            <span>{user.email}</span>
            {user.createdAt ? <span>Registrado {formatDate(user.createdAt)}</span> : null}
          </div>
        </div>

        {user.role !== "pending" ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Rol de ${user.fullName ?? user.email}`}
              value={user.role}
              disabled={pending}
              onChange={(e) => ejecutar(() => cambiarRol(user.id, e.target.value as ManagedUser["role"]))}
              className={`${control} cursor-pointer`}
            >
              <option value="member">Miembro</option>
              <option value="admin">Administrador</option>
              <option value="pending">Suspender (pendiente)</option>
            </select>

            {!esYo ? (
              confirmarBorrado ? (
                <>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => ejecutar(() => eliminarUsuario(user.id))}
                    className="inline-flex h-9 items-center gap-1.5 bg-danger px-3 text-sm text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                    Sí, eliminar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmarBorrado(false)}
                    className="h-9 border border-border-strong px-3 text-sm hover:bg-layer-hover"
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmarBorrado(true)}
                  className="inline-flex h-9 items-center gap-1.5 border border-border-strong px-3 text-sm text-danger-tx hover:bg-danger-bg"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Eliminar
                </button>
              )
            ) : null}
          </div>
        ) : null}
      </div>

      {/* ------------------------- Cuenta pendiente ------------------------ */}
      {user.role === "pending" ? (
        <div className="mt-3 border-l-2 border-amarillo bg-layer-2 p-3">
          <p className="text-xs text-tx-2">
            {rolAprobacion === "admin" ? (
              <>
                Un administrador pertenece a la <b className="font-medium">Vicerrectoría Académica</b>{" "}
                y ve todo el plan, así que no necesita área. Puedes asignarle una después si además
                dirige una dependencia.
              </>
            ) : (
              <>
                Esta persona no ve nada todavía. Un miembro necesita un área: sin ella la plataforma
                le queda en blanco, porque todo se filtra por ahí.
              </>
            )}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <select
              aria-label="Rol a asignar"
              value={rolAprobacion}
              onChange={(e) => setRolAprobacion(e.target.value as "member" | "admin")}
              className={`${control} cursor-pointer`}
            >
              <option value="member">Miembro de un área</option>
              <option value="admin">Administrador (Vicerrectoría)</option>
            </select>

            {/*
              El selector de área desaparece para un administrador en vez de
              quedar deshabilitado: un campo apagado invita a preguntarse qué
              falta para encenderlo, cuando aquí simplemente no aplica.
            */}
            {rolAprobacion === "member" ? (
              <select
                aria-label="Área a asignar"
                value={areaAprobacion}
                onChange={(e) => setAreaAprobacion(e.target.value)}
                className={`${control} cursor-pointer`}
              >
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              disabled={pending || (rolAprobacion === "member" && !areaAprobacion)}
              onClick={() =>
                ejecutar(() =>
                  aprobarUsuario(
                    user.id,
                    rolAprobacion === "admin" ? null : areaAprobacion,
                    rolAprobacion,
                  ),
                )
              }
              className="inline-flex h-9 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
            >
              {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
              Aprobar
            </button>
          </div>
        </div>
      ) : (
        /* ---------------------------- Sus áreas -------------------------- */
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            {user.areas.length === 0 ? (
              user.role === "admin" ? (
                <span className="inline-flex items-center gap-1.5 bg-azul-wash p-[5px_8px] text-xs text-azul">
                  <ShieldCheck className="size-3 shrink-0" aria-hidden="true" />
                  Vicerrectoría Académica
                </span>
              ) : (
                <span className="text-xs text-warn-tx">
                  Sin área asignada: no verá ningún indicador.
                </span>
              )
            ) : (
              user.areas.map((a) => (
                <span
                  key={a.id}
                  className={`inline-flex items-center gap-1.5 p-[5px_8px] text-xs ${
                    a.isPrimary ? "bg-azul-wash text-azul" : "bg-layer-2 text-tx-2"
                  }`}
                >
                  {a.isPrimary ? (
                    <Star className="size-3 shrink-0 fill-current" aria-label="Área principal" />
                  ) : (
                    <button
                      type="button"
                      title="Marcar como principal"
                      disabled={pending}
                      onClick={() => ejecutar(() => marcarPrincipal(user.id, a.id))}
                      className="text-tx-3 hover:text-azul"
                    >
                      <Star className="size-3" aria-hidden="true" />
                    </button>
                  )}
                  {a.name}
                  <button
                    type="button"
                    title="Quitar área"
                    disabled={pending}
                    onClick={() => ejecutar(() => quitarArea(user.id, a.id))}
                    className="text-tx-3 hover:text-danger"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </span>
              ))
            )}

            {sinAsignar.length > 0 ? (
              <select
                aria-label="Agregar área"
                value={areaNueva}
                disabled={pending}
                onChange={(e) => {
                  const id = e.target.value;
                  if (id) ejecutar(() => agregarArea(user.id, id));
                }}
                className="h-7 cursor-pointer border-0 border-b border-border-strong bg-layer-2 px-2 text-xs focus:border-azul focus:outline-none"
              >
                <option value="">+ Agregar área…</option>
                {sinAsignar.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>
      )}

      {error ? (
        <div role="alert" className="mt-3 border-l-2 border-danger bg-danger-bg p-2.5 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}
    </div>
  );
}
