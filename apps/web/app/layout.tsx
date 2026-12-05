import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Cabecera, Pie } from "@/components/Marco";
import { JsonLd } from "@/components/Seo";
import { anuncios, gaId, sitio } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(sitio.url),
  title: { default: `${sitio.nombre}: ${sitio.lema}`, template: `%s | ${sitio.nombre}` },
  description:
    "Convocatorias CAS, 276, 728, prácticas y empleo privado en las 25 regiones del Perú. Filtra por región, carrera y sueldo, y recibe alertas gratis.",
  openGraph: { siteName: sitio.nombre, locale: "es_PE", type: "website" },
  other: anuncios.cliente ? { "google-adsense-account": anuncios.cliente } : {},
};

export const viewport: Viewport = { themeColor: "#0f766e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PE">
      <head>
        {/* Ternario con null: con `cliente && …` un cliente vacío ("") quedaría como nodo de texto en <head>. */}
        {anuncios.cliente ? (
          // Código de AdSense en <head>: lo exige la verificación del sitio y activa los Auto Ads
          // (anclados y viñetas se configuran en el panel de AdSense).
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${anuncios.cliente}`}
            crossOrigin="anonymous"
          />
        ) : null}
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        <Cabecera />
        <main className="flex-1">{children}</main>
        <Pie />
        <JsonLd
          datos={{
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: sitio.nombre,
            url: sitio.url,
            potentialAction: {
              "@type": "SearchAction",
              target: { "@type": "EntryPoint", urlTemplate: `${sitio.url}/trabajos?q={q}` },
              "query-input": "required name=q",
            },
          }}
        />
        {gaId && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
