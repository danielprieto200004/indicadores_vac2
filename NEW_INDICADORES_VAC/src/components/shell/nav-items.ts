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
  { href: "/areas", label: "Áreas y escuelas", roles: ["member", "admin"] },
  { href: "/cierre", label: "Cierre de año", roles: ["admin"], group: "Gestión" },
  { href: "/reportes", label: "Reportes", roles: ["admin"] },
  { href: "/asistente", label: "Consultas", roles: ["admin"] },
  { href: "/recordatorios", label: "Recordatorios", roles: ["admin"] },
  { href: "/usuarios", label: "Usuarios", roles: ["admin"] },
];

/**
 * El menú de quien reporta debe nombrar lo que esa persona va a encontrar.
 *
 * «Áreas y escuelas» promete un directorio de las once; un miembro solo ve
 * la suya, así que el rótulo estaría mintiendo. Se usa una forma corta y no
 * el nombre del área: «Dirección de Currículo, Enseñanza y Evaluación» no
 * cabe en una barra de 248px y se partiría en tres renglones. El nombre
 * completo ya encabeza la página.
 */
export function navFor(role: Role, areaCount = 0): NavItem[] {
  return NAV.filter((i) => i.roles.includes(role)).map((i) => {
    if (i.href !== "/areas" || role === "admin") return i;
    return { ...i, label: areaCount > 1 ? "Mis áreas" : "Mi área" };
  });
}

export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
