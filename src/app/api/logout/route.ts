// Cierra la sesión borrando la cookie.
import { COOKIE_SESION } from "@/lib/sesion";

export async function POST() {
  const respuesta = Response.json({ ok: true });
  respuesta.headers.append(
    "Set-Cookie",
    `${COOKIE_SESION}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
  );
  return respuesta;
}
