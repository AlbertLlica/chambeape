import { anuncios } from "@/lib/site";
import { Anuncio } from "./Anuncio";

/** Atajos de servidor: leen la configuración y pasan solo lo necesario al componente cliente. */
export const AnuncioTop = () => <Anuncio cliente={anuncios.cliente} slot={anuncios.slotTop} tipo="display" />;

export const AnuncioInFeed = () => (
  <Anuncio cliente={anuncios.cliente} slot={anuncios.slotInFeed} tipo="infeed" layoutKey={anuncios.layoutKeyInFeed} />
);

export const AnuncioArticulo = () => <Anuncio cliente={anuncios.cliente} slot={anuncios.slotArticulo} tipo="articulo" />;
