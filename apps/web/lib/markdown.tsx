import Link from "next/link";
import { Fragment, type ReactNode } from "react";

/** Markdown mínimo para las guías: ##, ###, párrafos, listas (- / 1.), **negrita** y [enlaces](/ruta). */
function enLinea(texto: string): ReactNode[] {
  const partes = texto.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return partes.map((p, i) => {
    if (p.startsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    const m = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (m) return m[2].startsWith("/") ? <Link key={i} href={m[2]}>{m[1]}</Link> : <a key={i} href={m[2]} target="_blank" rel="noopener">{m[1]}</a>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}

export function Markdown({ texto }: { texto: string }) {
  const bloques = texto.trim().split(/\n\s*\n/);
  return (
    <>
      {bloques.map((b, i) => {
        const l = b.trim();
        if (l.startsWith("### ")) return <h3 key={i}>{enLinea(l.slice(4))}</h3>;
        if (l.startsWith("## ")) return <h2 key={i}>{enLinea(l.slice(3))}</h2>;
        const lineas = l.split("\n").map((x) => x.trim());
        if (lineas.every((x) => x.startsWith("- "))) return <ul key={i}>{lineas.map((x, j) => <li key={j}>{enLinea(x.slice(2))}</li>)}</ul>;
        if (lineas.every((x) => /^\d+\. /.test(x))) return <ol key={i}>{lineas.map((x, j) => <li key={j}>{enLinea(x.replace(/^\d+\. /, ""))}</li>)}</ol>;
        return <p key={i}>{enLinea(lineas.join(" "))}</p>;
      })}
    </>
  );
}
