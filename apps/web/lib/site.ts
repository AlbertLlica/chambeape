export const sitio = {
  nombre: process.env.SITE_NAME ?? "ChambeaPE",
  url: (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  email: process.env.CONTACT_EMAIL ?? "contacto@chambea.pe",
  lema: "Convocatorias de trabajo y prácticas en todo el Perú",
};

export const anuncios = {
  cliente: process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "",
  slotTop: process.env.NEXT_PUBLIC_AD_SLOT_TOP ?? "",
  slotInFeed: process.env.NEXT_PUBLIC_AD_SLOT_INFEED ?? "",
  layoutKeyInFeed: process.env.NEXT_PUBLIC_AD_INFEED_LAYOUT_KEY ?? "",
  slotArticulo: process.env.NEXT_PUBLIC_AD_SLOT_ARTICULO ?? "",
  /** Un anuncio in-feed cada N tarjetas */
  cadaN: 6,
};

export const gaId = process.env.NEXT_PUBLIC_GA_ID ?? "";

export const POR_PAGINA = 20;

export const anioActual = () => Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric" }).format(new Date()));

/** true durante `next build` sin BD (Docker: BUILD_SIN_BD=1). La página se regenera al arrancar. */
export const enBuild = () => process.env.NEXT_PHASE === "phase-production-build" && process.env.BUILD_SIN_BD === "1";
export const POR_SITEMAP = 10000;
