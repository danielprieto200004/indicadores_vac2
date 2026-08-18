"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";

/**
 * Filtros de alcance. Viven en la URL, no en estado del componente: así el
 * tablero filtrado se puede compartir por enlace, marcar y recargar sin
 * perderlo. Solo área y objetivo — el estado se filtra dentro de la tabla,
 * para no falsear las cifras de arriba.
 */
export function Filters({
  areas,
  objectives,
}: {
  areas: { id: string; name: string }[];
  objectives: { id: string; shortName: string }[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  // El mismo control sirve en el tablero y en el reporte, así que la ruta se
  // lee del navegador en vez de estar fija: escribirla a mano aquí sacaría al
  // usuario de la página al cambiar un filtro.
  const pathname = usePathname();

  const area = params.get("area") ?? "";
  const objetivo = params.get("objetivo") ?? "";

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.push(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  }

  const base =
    "h-9 max-w-[290px] cursor-pointer appearance-none border-0 border-b bg-layer-2 pl-3 pr-8 text-sm";
  const on = "border-azul bg-azul-wash font-semibold text-azul";
  const off = "border-border-strong hover:bg-layer-hover";

  return (
    <div className="sticky top-[51px] z-30 flex flex-wrap items-center gap-2.5 border-b border-border bg-layer px-6 py-3 no-print">
      <span className="text-xs font-semibold uppercase tracking-[.32px] text-tx-3">Ver</span>

      <div className="relative">
        <select
          aria-label="Filtrar por área"
          value={area}
          onChange={(e) => set("area", e.target.value)}
          className={`${base} ${area ? on : off}`}
        >
          <option value="">Todas las áreas</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2 top-2.5 size-4"
          aria-hidden="true"
        />
      </div>

      <div className="relative">
        <select
          aria-label="Filtrar por objetivo macro"
          value={objetivo}
          onChange={(e) => set("objetivo", e.target.value)}
          className={`${base} ${objetivo ? on : off}`}
        >
          <option value="">Todos los objetivos macro</option>
          {objectives.map((o) => (
            <option key={o.id} value={o.id}>
              {o.shortName}
            </option>
          ))}
          <option value="propios">Sin objetivo macro (propios del área)</option>
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2 top-2.5 size-4"
          aria-hidden="true"
        />
      </div>

      {area || objetivo ? (
        <button
          type="button"
          onClick={() => router.push(pathname, { scroll: false })}
          className="px-1.5 text-sm text-azul-claro hover:underline"
        >
          Quitar filtros
        </button>
      ) : null}
    </div>
  );
}
