// Cupo de informes de cada usuario (solo el usuario de demostración tiene límite).
//
// Solo lo usa el servidor: la pantalla muestra la leyenda y la ruta
// /api/analizar es la que realmente impide crear un informe de más.
import { cookies } from "next/headers";
import { contarInformesDe } from "@/lib/informes";
import { COOKIE_SESION, usuarioDelToken } from "@/lib/sesion";
import { limiteDeInformes, type NombreUsuario } from "@/lib/usuarios";

export type Cupo = { limite: number; usados: number; restantes: number };

/** Cupo del usuario, o null si no tiene límite. */
export async function cupoDe(usuario: NombreUsuario): Promise<Cupo | null> {
  const limite = limiteDeInformes(usuario);
  if (limite === null) return null;
  const usados = await contarInformesDe(usuario);
  return { limite, usados, restantes: Math.max(0, limite - usados) };
}

/** Usuario de la sesión actual, para las pantallas del servidor. */
export async function usuarioActual(): Promise<NombreUsuario | null> {
  const valor = (await cookies()).get(COOKIE_SESION)?.value;
  return usuarioDelToken(valor);
}
