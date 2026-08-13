import type { Role } from "@/server/domain";

export type NavItem = {
  href: string;
  label: string;
  roles: Role[];
  /** Encabezado de grupo que precede a este ítem. */
  group?: string;
  /**
   * Pantalla todavía no construida. Se muestra en el menú para que la hoja
   * de ruta quede a la vista, pero no navega: un enlace a un 404 es peor
   * que no tener el enlace.
   */
  pending?: boolean;
};

export const NAV: NavItem[] = [
  { href: "/", label: "Tablero", roles: ["member", "admin"], group: "Seguimiento" },
  { href: "/indicadores", label: "Gestión de indicadores", roles: ["member", "admin"] },
  { href: "/areas", label: "Áreas y escuelas", roles: ["member", "admin"], pending: true },
  { href: "/cierre", label: "Cierre de año", roles: ["admin"], group: "Gestión", pending: true },
  { href: "/reportes", label: "Reportes", roles: ["admin"], pending: true },
  { href: "/usuarios", label: "Usuarios", roles: ["admin"], pending: true },
];

export function navFor(role: Role): NavItem[] {
  return NAV.filter((i) => i.roles.includes(role));
}

export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
