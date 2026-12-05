import { NextResponse, type NextRequest } from "next/server";
import { credencialValida } from "@/lib/auth-admin";
import { excedido, ipDe, permitir } from "@/lib/seguridad";

/** Peticiones dinámicas por IP y minuto (0 = sin límite). Lo estático (_next/static, imágenes) no cuenta. */
const LIMITE_GLOBAL = Number(process.env.RATE_LIMIT_POR_MINUTO ?? 600);
/** Intentos fallidos de login al admin por IP cada 15 minutos. */
const FALLOS_ADMIN = 10;

const demasiadas = (segundos: number) =>
  new NextResponse("Demasiadas solicitudes. Intenta de nuevo en un momento.", {
    status: 429,
    headers: { "Retry-After": String(segundos), "Cache-Control": "no-store" },
  });

export function proxy(req: NextRequest) {
  const ip = ipDe(req.headers);
  const ruta = req.nextUrl.pathname;

  // 1) Freno general contra inundaciones de peticiones (scrapers agresivos, floods de capa 7).
  if (ip && LIMITE_GLOBAL > 0 && !permitir(`global:${ip}`, LIMITE_GLOBAL, 60_000)) return demasiadas(60);

  // 2) Admin: Basic Auth con bloqueo por fuerza bruta.
  if (ruta === "/admin" || ruta.startsWith("/admin/")) {
    const claveFallos = `admin-fallos:${ip ?? "?"}`;
    if (excedido(claveFallos, FALLOS_ADMIN)) return demasiadas(900);
    if (credencialValida(req.headers.get("authorization"))) return NextResponse.next();
    if (req.headers.get("authorization")) permitir(claveFallos, FALLOS_ADMIN, 15 * 60_000);
    return new NextResponse("Acceso restringido", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="admin", charset="UTF-8"', "Cache-Control": "no-store" },
    });
  }
  return NextResponse.next();
}

export const config = {
  // Todo menos archivos estáticos (ya los sirve la CDN y no tocan la BD).
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|woff2?)$).*)"],
};
