import { Target, CalendarCheck, Paperclip } from "lucide-react";

import { quarterLabel, quarterOf } from "@/lib/utils";

/**
 * Marco de las pantallas de entrada.
 *
 * A la izquierda, el azul institucional con lo que hay que saber ANTES de
 * escribir la contraseña. A la derecha, el formulario y nada más: el color
 * vive en el panel para no competir con los campos.
 *
 * Sobre las proporciones: el contenido de cada mitad va dentro de un
 * contenedor con ancho máximo y centrado, no pegado al borde. En un monitor
 * de 2000px, un texto alineado a la izquierda del panel deja un vacío de mil
 * píxeles a su derecha y el conjunto se lee desbalanceado. El tamaño del
 * título usa `clamp` por lo mismo: 40px que se ven grandes en un portátil
 * quedan pequeños en un monitor ancho.
 *
 * En pantallas angostas el panel desaparece: en un teléfono, desplazarse por
 * un texto de presentación para llegar a la contraseña es un estorbo.
 */
export function AuthLayout({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const { year, quarter } = quarterOf();

  const compilado = process.env.NEXT_PUBLIC_BUILD_TIME;
  const actualizada = compilado
    ? new Date(compilado).toLocaleDateString("es-CO", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <main
      id="contenido"
      className="grid min-h-dvh lg:grid-cols-[1.1fr_minmax(460px,0.9fr)] xl:grid-cols-[1.2fr_minmax(500px,0.8fr)]"
    >
      {/* ---------------------- Panel institucional --------------------- */}
      <section className="hidden bg-azul text-white lg:block">
        <div className="mx-auto flex h-full max-w-[640px] flex-col justify-between px-10 py-10 xl:px-12 xl:py-14">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center bg-amarillo text-sm font-bold text-azul">
              U
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold">Indicadores</div>
              <div className="text-xs text-[#bcd0ea]">Vicerrectoría Académica</div>
            </div>
          </div>

          <div className="py-10">
            <h1 className="text-balance font-light leading-[1.12] text-[clamp(2.4rem,3.4vw,3.6rem)]">
              El plan de desarrollo,
              <br />
              <span className="border-b-4 border-amarillo pb-1.5 font-normal">
                medido cada trimestre
              </span>
            </h1>

            <p className="mt-8 max-w-[46ch] text-[clamp(0.95rem,1.05vw,1.1rem)] leading-relaxed text-[#d6e2f2]">
              Los objetivos macro de la Vicerrectoría Académica se sostienen con indicadores
              concretos de cada dirección y cada escuela de la Rectoría Bogotá. Aquí se registra
              cómo van, con la evidencia que lo respalda.
            </p>

            <ul className="mt-10 space-y-6 border-t border-white/15 pt-8">
              {[
                {
                  icon: CalendarCheck,
                  t: "Un reporte por trimestre",
                  d: "Cada área registra su avance dentro del periodo abierto. Un solo reporte por indicador, que se puede corregir hasta el cierre.",
                },
                {
                  icon: Paperclip,
                  t: "Con evidencia y con contexto",
                  d: "La cifra va acompañada de lo que se hizo y del archivo que lo sustenta. Las observaciones anteriores no se borran: se leen en orden.",
                },
                {
                  icon: Target,
                  t: "Y suma al objetivo institucional",
                  d: "El avance de cada objetivo macro es el de los indicadores que lo sostienen. Lo que no se reporta también se ve.",
                },
              ].map((x) => (
                <li key={x.t} className="flex gap-4">
                  <x.icon className="mt-0.5 size-5 shrink-0 text-amarillo" aria-hidden="true" />
                  <div>
                    <div className="text-[15px] font-semibold">{x.t}</div>
                    <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-[#bcd0ea]">
                      {x.d}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8fb0d8]">
            <span className="bg-white/10 px-2 py-1 font-semibold text-white">
              {quarterLabel(year, quarter)} en curso
            </span>
            <span>Uso exclusivo de la comunidad UNIMINUTO · Rectoría Bogotá</span>
          </div>
        </div>
      </section>

      {/* --------------------------- Formulario -------------------------- */}
      <section className="flex flex-col justify-center bg-bg px-5 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-[400px]">
          {/* En móvil el panel no se muestra, así que la marca va aquí. */}
          <div className="mb-7 lg:hidden">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center bg-azul text-xs font-bold text-white">
                U
              </span>
              <div>
                <div className="text-base font-semibold">Indicadores VAC</div>
                <div className="text-xs text-tx-2">Vicerrectoría Académica</div>
              </div>
            </div>
            <div className="mt-3 inline-block bg-azul-wash px-2 py-1 text-[11px] font-semibold text-azul">
              {quarterLabel(year, quarter)} en curso
            </div>
          </div>

          {children}

          {aside}

          <div className="mt-8 space-y-1.5 border-t border-border pt-5 text-center text-xs text-tx-3">
            <p>¿Problemas para entrar? Comunícate con la Vicerrectoría Académica.</p>
            {actualizada ? <p>Plataforma actualizada el {actualizada}</p> : null}
            {/*
              El crédito va en gris tenue y al final: reconoce a quien la
              construyó sin competir con la identidad institucional, que es
              de quien la plataforma es.
            */}
            <p className="pt-1 text-tx-3">
              Plataforma desarrollada por <span className="font-medium">Symbiotic</span>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
