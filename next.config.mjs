import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Azure App Service ejecuta `node server.js`: no sabe de Next ni corre
  // `next start`. `standalone` produce ese server.js junto con SOLO las
  // dependencias que el servidor necesita — unos 80 MB en vez de los 493 MB
  // de node_modules. Vercel no lo necesitaba porque empaqueta por su cuenta.
  output: "standalone",

  outputFileTracingRoot: __dirname,
  serverExternalPackages: ["@react-pdf/renderer"],
  env: {
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
};

export default nextConfig;

