import { cn } from "@/lib/utils";
import { styleOf } from "@/lib/status-ui";
import type { TrafficLight } from "@/lib/status";

/** Etiqueta de estado: color + ícono + texto. El color nunca va solo. */
export function StatusTag({
  status,
  label,
  className,
}: {
  status: TrafficLight | null | undefined;
  label?: string;
  className?: string;
}) {
  const s = styleOf(status);
  const Icon = s.icon;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-xl px-2.5 text-xs whitespace-nowrap",
        className,
      )}
      style={{ background: s.bg, color: s.fg }}
    >
      <Icon className="size-3" aria-hidden="true" />
      {label ?? s.label}
    </span>
  );
}

/** Barra de avance. Hereda el color del semáforo, no lo inventa. */
export function Bar({
  percent,
  color,
  className,
  height = "h-2",
}: {
  percent: number | null;
  color: string;
  className?: string;
  height?: string;
}) {
  return (
    <div className={cn("bg-border", height, className)}>
      <div className="h-full" style={{ width: `${percent ?? 0}%`, background: color }} />
    </div>
  );
}

/** Encabezado de sección con el subrayado amarillo de marca. */
export function SectionBar({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3.5 border-t border-border bg-layer px-4 pb-3 pt-4">
      <h2 className="text-base font-semibold after:mt-[7px] after:block after:h-[3px] after:w-[34px] after:bg-amarillo after:content-['']">
        {title}
      </h2>
      {hint ? <span className="text-xs tracking-[.32px] text-tx-2">{hint}</span> : null}
      {action}
    </div>
  );
}

/** Celda blanca sobre la retícula gris — la profundidad de Carbon. */
export function Cell({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("min-w-0 bg-layer p-4", className)} {...props} />;
}

export function Grid({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("grid gap-px bg-border", className)} {...props} />;
}
