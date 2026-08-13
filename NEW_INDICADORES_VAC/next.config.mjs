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

  env: {
    // Momento en que se compiló esta versión. Se muestra en la pantalla de
    // entrada para que quien la abra sepa si está viendo lo último o una
    // pestaña que lleva días abierta.
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
};

export default nextConfig;
