"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { CalendarDays, Menu, UserRound, X } from "lucide-react";

import { isActive, navFor } from "@/components/shell/nav-items";
import type { Profile } from "@/server/domain";
import { quarterLabel, quarterOf } from "@/lib/utils";

function Nav({
  role,
  areaCount,
  onNavigate,
}: {
  role: Profile["role"];
  areaCount: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const items = navFor(role, areaCount);

  return (
    <nav aria-label="Navegación principal" className="pt-3.5">
      {items.map((item) => (
        <div key={item.href}>
          {item.group ? (
            <div className="px-4 pb-1.5 pt-2.5 text-xs font-semibold uppercase tracking-[.32px] text-tx-3">
              {item.group}
            </div>
          ) : null}
          {item.pending ? (
            <span
              className="flex h-[34px] cursor-default items-center gap-2 border-l-[3px] border-transparent px-4 text-sm text-tx-3"
              title="Todavía no construida"
            >
              {item.label}
              <span className="ml-auto bg-layer-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[.3px]">
                pronto
              </span>
            </span>
          ) : (
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive(item.href, pathname) ? "page" : undefined}
              className={`flex h-[34px] items-center border-l-[3px] px-4 text-sm ${
                isActive(item.href, pathname)
                  ? "border-azul bg-azul-wash font-semibold text-azul"
                  : "border-transparent text-tx hover:bg-layer-hover"
              }`}
            >
              {item.label}
            </Link>
          )}
        </div>
      ))}
    </nav>
  );
}

/** Barra superior: negro Carbon reemplazado por el azul institucional,
 *  con el cintillo amarillo que es la firma de marca. */
function Shell({ profile, onMenu }: { profile: Profile; onMenu: () => void }) {
  const { year, quarter } = quarterOf();

  return (
    <header className="sticky top-0 z-40 flex h-[51px] items-stretch border-b-[3px] border-amarillo bg-azul text-white no-print">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Abrir menú"
        className="grid w-12 place-items-center hover:bg-white/12 md:hidden"
      >
        <Menu className="size-[18px]" />
      </button>

      <div className="flex items-center gap-2.5 px-4 whitespace-nowrap">
        <span className="grid size-[26px] shrink-0 place-items-center bg-amarillo text-[11px] font-bold text-azul">
          U
        </span>
        <b className="text-sm font-semibold">Indicadores</b>
        <span className="hidden text-sm text-[#bcd0ea] sm:inline">Vicerrectoría Académica</span>
      </div>

      <div className="flex-1" />

      <span className="hidden items-center gap-2 border-l border-white/18 px-4 text-sm sm:flex">
        <CalendarDays className="size-4" aria-hidden="true" />
        {quarterLabel(year, quarter)}
      </span>
      <span
        className="flex items-center gap-2 border-l border-white/18 px-4 text-sm"
        title={profile.email ?? undefined}
      >
        <UserRound className="size-4" aria-hidden="true" />
        <span className="hidden md:inline">
          {profile.fullName?.split(" ")[0] ?? profile.email?.split("@")[0]}
        </span>
      </span>
    </header>
  );
}

export function AppShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      <Shell profile={profile} onMenu={() => setOpen(true)} />

      {/*
        Al imprimir, el menú lateral se oculta pero su columna de 248px
        seguiría reservada: la hoja saldría corrida y con un margen fantasma.
        `print:block` deshace la retícula para que ocupe la página completa.
      */}
      <div className="grid min-h-[calc(100dvh-51px)] md:grid-cols-[248px_minmax(0,1fr)] print:block print:min-h-0">
        <aside className="hidden border-r border-border bg-layer md:block no-print">
          <Nav role={profile.role} areaCount={profile.areas.length} />
          <form action="/auth/signout" method="post" className="p-3">
            <button
              type="submit"
              className="h-8 w-full border-b border-border-strong bg-layer-2 px-3 text-sm hover:bg-layer-hover"
            >
              Cerrar sesión
            </button>
          </form>

          <p className="px-4 pb-4 text-[11px] leading-relaxed text-tx-3">
            Plataforma desarrollada por <span className="font-medium">Symbiotic</span>
          </p>
        </aside>

        <main className="min-w-0">{children}</main>
      </div>

      {/* En móvil el menú vive en un cajón: la plataforma anterior
          simplemente no tenía navegación bajo 768 px. */}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
          <Dialog.Content
            className="fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-layer shadow-xl focus:outline-none"
            aria-describedby={undefined}
          >
            <div className="flex h-[51px] items-center justify-between border-b border-border px-4">
              <Dialog.Title className="text-sm font-semibold">Indicadores VAC</Dialog.Title>
              <Dialog.Close aria-label="Cerrar menú" className="p-1">
                <X className="size-[18px]" />
              </Dialog.Close>
            </div>
            <div className="flex-1 overflow-y-auto">
              <Nav
                role={profile.role}
                areaCount={profile.areas.length}
                onNavigate={() => setOpen(false)}
              />
            </div>
            <form action="/auth/signout" method="post" className="border-t border-border p-3">
              <button
                type="submit"
                className="h-8 w-full border-b border-border-strong bg-layer-2 px-3 text-sm"
              >
                Cerrar sesión
              </button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
