"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";

/**
 * Filtros del listado. Como en el tablero, viven en la URL para poder
 * compartir y recargar sin perderlos.
 *
 * "Solo pendientes" es un interruptor y no una opción de un desplegable
 * porque es LA pregunta que trae aquí a la mayoría: qué me falta reportar.
 */
export function IndicatorFilters({
  areas,
  showAreas,
  total,
  pendientes,
}: {
  areas: { id: string; name: string }[];
  showAreas: boolean;
  total: number;
  pendientes: number;
}) {
  const router = useRouter();
  const params = useSearchParams();

  const area = params.get("area") ?? "";
  const q = params.get("q") ?? "";
  const soloPendientes = params.get("pendientes") === "1";

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.push(next.size ? `/indicadores?${next}` : "/indicadores", { scroll: false });
  }

  const base =
    "h-9 max-w-[290px] cursor-pointer appearance-none border-0 border-b bg-layer-2 pl-3 pr-8 text-sm";
  const on = "border-azul bg-azul-wash font-semibold text-azul";
  const off = "border-border-strong hover:bg-layer-hover";

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-layer px-6 py-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-tx-3"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Buscar indicador"
          placeholder="Buscar indicador…"
          defaultValue={q}
          onChange={(e) => set("q", e.target.value)}
          className="h-9 w-[260px] border-0 border-b border-border-strong bg-layer-2 pl-8 pr-3 text-sm hover:bg-layer-hover focus:border-azul focus:outline-none"
        />
      </div>

      {showAreas && areas.length > 1 ? (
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
      ) : null}

      <button
        type="button"
        aria-pressed={soloPendientes}
        onClick={() => set("pendientes", soloPendientes ? "" : "1")}
        className={`h-9 border-b px-3 text-sm ${
          soloPendientes
            ? "border-azul bg-azul-wash font-semibold text-azul"
            : "border-border-strong bg-layer-2 hover:bg-layer-hover"
        }`}
      >
        Solo pendientes ({pendientes})
      </button>

      {area || q || soloPendientes ? (
        <button
          type="button"
          onClick={() => router.push("/indicadores", { scroll: false })}
          className="px-1.5 text-sm text-azul-claro hover:underline"
        >
          Quitar filtros
        </button>
      ) : (
        <span className="text-xs text-tx-3">{total} indicadores</span>
      )}
    </div>
  );
}
