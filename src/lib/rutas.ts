/**
 * Evita redirecciones a otros sitios: solo acepta rutas internas como "/algo".
 * Si alguien arma un link de login con ?siguiente=https://sitio-malicioso.com,
 * se ignora y se va al inicio.
 */
export function rutaInternaSegura(ruta: string | null | undefined): string {
  if (!ruta || !ruta.startsWith("/") || ruta.startsWith("//") || ruta.startsWith("/\\")) {
    return "/";
  }
  return ruta;
}
