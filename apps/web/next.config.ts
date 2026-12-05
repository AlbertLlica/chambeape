import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// En el monorepo el .env vive en la raíz; Next solo mira apps/web.
const envRaiz = path.join(import.meta.dirname, "../../.env");
if (existsSync(envRaiz)) process.loadEnvFile(envRaiz);

const produccion = process.env.NODE_ENV === "production";

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  transpilePackages: ["@chambea/core", "@chambea/worker"],
  // Demo sin servidor: el volcado de PGlite viaja dentro de las funciones.
  outputFileTracingIncludes: process.env.DATABASE_URL?.startsWith("pglite-dump:") ? { "/**/*": ["./data/**"] } : {},
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "unpdf", "mammoth"],
  // Subida de CV (máx. 5 MB) mediante Server Action; el margen cubre la cabecera multipart.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  poweredByHeader: false,
  // Los logos se sirven tal cual: optimizar imágenes gasta CPU del droplet.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Anti-clickjacking (navegadores viejos usan X-Frame-Options; los nuevos, frame-ancestors).
          { key: "X-Frame-Options", value: "DENY" },
          // CSP sin restringir scripts: una CSP con nonce obliga a render dinámico (rompe ISR/caché)
          // y AdSense/GA cargan scripts de muchos dominios. Esto bloquea lo más explotable:
          // <object>/<embed>, <base> inyectado, formularios que envían a otro dominio e incrustar el sitio.
          {
            key: "Content-Security-Policy",
            value: `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'${produccion ? "; upgrade-insecure-requests" : ""}`,
          },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          ...(produccion ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
        ],
      },
    ];
  },
};

export default config;
