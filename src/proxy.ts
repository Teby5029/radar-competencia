// "Portero" de la app: Next.js lo ejecuta antes de cada pedido.
// Si no hay una sesión válida:
// - a las pantallas las manda al login;
// - a las rutas /api les responde "no autorizado" (401).
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, tokenSesionValido } from "@/lib/sesion";

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(COOKIE_SESION)?.value;
  if (await tokenSesionValido(token)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ mensaje: "Necesitás iniciar sesión." }, { status: 401 });
  }

  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("siguiente", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Se protege todo, salvo el login y los archivos internos de Next.js.
  matcher: ["/((?!login|api/login|_next/static|_next/image|favicon.ico).*)"],
};
