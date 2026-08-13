"use client";

import { Printer } from "lucide-react";

/**
 * El PDF sale por la impresión del navegador.
 *
 * Se descartó generarlo en el servidor con una librería: el diálogo de
 * impresión produce un PDF vectorial —el texto se puede buscar y copiar, y
 * las gráficas no pixelan al ampliar— usando exactamente el mismo HTML que
 * ya está en pantalla. Una librería de PDF significaría mantener dos
 * maquetaciones del mismo reporte y que se desincronicen.
 */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex h-10 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro"
    >
      <Printer className="size-4" aria-hidden="true" />
      Descargar PDF
    </button>
  );
}
