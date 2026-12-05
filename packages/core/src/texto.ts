/** Minúsculas, sin tildes, solo letras/números/espacios. Conserva la ñ. */
export function normalizar(s: string | null | undefined): string {
  return String(s ?? "")
    .toLowerCase()
    .replace(/ñ/g, "\u0000")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0000/g, "ñ")
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();
}

export function slugify(s: string, max = 80): string {
  return normalizar(s)
    .replace(/ñ/g, "n")
    .replace(/\s+/g, "-")
    .slice(0, max)
    .replace(/-+$/g, "");
}

/** ¿Aparece el término (ya normalizado) como palabra/frase completa dentro del texto normalizado? */
export function contieneTermino(textoNorm: string, termino: string): boolean {
  return ` ${textoNorm} `.includes(` ${termino} `);
}

/** Fecha de hoy en Perú (YYYY-MM-DD), sin importar la zona horaria del servidor. */
export function hoyLima(desplazamientoDias = 0): string {
  const d = new Date(Date.now() + desplazamientoDias * 864e5);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(d);
}
