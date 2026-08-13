import Link from "next/link";
import { Target, CalendarCheck, Paperclip } from "lucide-react";

/**
 * Marco de las pantallas de entrada.
 *
 * A la izquierda, el azul institucional con lo que hay que saber ANTES de
 * escribir la contraseña: qué es esta plataforma, cada cuánto se reporta y
 * qué se espera de quien entra. La versión anterior lo dejaba todo en una
 * tarjeta gris sobre fondo gris, y quien llegaba por un enlace no tenía
 * forma de saber a qué estaba entrando.
 *
 * A la derecha, el formulario y nada más. El color vive en el panel para no
 * competir con los campos.
 *
 * En pantallas angostas el panel desaparece: en un teléfono, obligar a
 * desplazarse por un texto de presentación para llegar a la contraseña es
 * un estorbo, no una bienvenida.
 */
export function AuthLayout({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <main id="contenido" className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_520px]">
      {/* ---------------------- Panel institucional --------------------- */}
      <section className="hidden flex-col justify-between bg-azul p-10 text-white lg:flex xl:p-14">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center bg-amarillo text-sm font-bold text-azul">
            U
          </span>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Indicadores</div>
            <div className="text-xs text-[#bcd0ea]">Vicerrectoría Académica</div>
          </div>
        </div>

        <div className="max-w-xl">
          <h1 className="text-balance text-[40px] font-light leading-[1.15] xl:text-[46px]">
            El plan de desarrollo,
            <br />
            <span className="border-b-4 border-amarillo pb-1 font-normal">medido cada trimestre</span>
          </h1>

          <p className="mt-7 max-w-lg text-[15px] leading-relaxed text-[#d6e2f2]">
            Los objetivos macro de la Vicerrectoría Académica se sostienen con indicadores
            concretos de cada dirección y cada escuela de la Rectoría Bogotá. Aquí se registra
            cómo van, con la evidencia que lo respalda.
          </p>

          <ul className="mt-9 space-y-5">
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
                  <div className="text-sm font-semibold">{x.t}</div>
                  <p className="mt-1 max-w-md text-[13px] leading-relaxed text-[#bcd0ea]">{x.d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-[#8fb0d8]">
          Uso exclusivo de la comunidad UNIMINUTO · Rectoría Bogotá
        </p>
      </section>

      {/* --------------------------- Formulario -------------------------- */}
      <section className="flex flex-col justify-center bg-bg px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          {/* En móvil el panel no se muestra, así que la marca va aquí. */}
          <div className="mb-7 flex items-center gap-2.5 lg:hidden">
            <span className="grid size-9 place-items-center bg-azul text-xs font-bold text-white">
              U
            </span>
            <div>
              <div className="text-base font-semibold">Indicadores VAC</div>
              <div className="text-xs text-tx-2">Vicerrectoría Académica</div>
            </div>
          </div>

          {children}

          {aside}

          <p className="mt-7 text-center text-xs text-tx-3">
            ¿Problemas para entrar?{" "}
            <Link href="/login" className="text-azul-claro hover:underline">
              Comunícate con la Vicerrectoría Académica
            </Link>
            .
          </p>
        </div>
      </section>
    </main>
  );
}
