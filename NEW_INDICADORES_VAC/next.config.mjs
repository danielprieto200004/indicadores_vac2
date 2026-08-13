import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Requerido por Azure App Service más adelante.
  output: "standalone",

  // Hay varios package-lock.json en el árbol (el proyecto viejo, este, y uno
  // en el home). Sin esto Next infiere mal la raíz del espacio de trabajo.
  turbopack: { root: dirname(fileURLToPath(import.meta.url)) },

  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
