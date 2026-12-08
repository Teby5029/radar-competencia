// Sesión con usuario y contraseña (los usuarios están en usuarios.ts).
//
// Cómo funciona, en simple:
// - Quien escribe un usuario y su contraseña correcta recibe una "cookie" (un
//   dato que el navegador guarda y manda en cada pedido) con el usuario, una
//   fecha de vencimiento y una firma.
// - La firma se calcula con AUTH_SECRET, que solo conoce el servidor. Si alguien
//   modifica la cookie (por ejemplo, para cambiar de usuario) o inventa una, la
//   firma no coincide y se rechaza.
// - Se usa la criptografía que ya viene incluida en Node (Web Crypto): no hace
//   falta instalar nada.
import { contrasenaDe, esUsuario, type NombreUsuario } from "@/lib/usuarios";

export const COOKIE_SESION = "radar_sesion";
export const DURACION_SESION_SEGUNDOS = 7 * 24 * 60 * 60; // 7 días

const codificador = new TextEncoder();

function aHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function firmar(texto: string, secreto: string): Promise<string> {
  const clave = await crypto.subtle.importKey(
    "raw",
    codificador.encode(secreto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return aHex(await crypto.subtle.sign("HMAC", clave, codificador.encode(texto)));
}

/** Compara dos textos tardando siempre lo mismo, para no dar pistas por el tiempo de respuesta. */
function igualesTiempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferencia = 0;
  for (let i = 0; i < a.length; i++) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

/** Devuelve el secreto de firma, o null si falta o es demasiado corto. */
function secretoDeFirma(): string | null {
  const secreto = process.env.AUTH_SECRET;
  return secreto && secreto.length >= 32 ? secreto : null;
}

/** Indica si la app tiene configurados la contraseña de admin y el secreto. */
export function accesoConfigurado(): boolean {
  return contrasenaDe("admin") !== null && secretoDeFirma() !== null;
}

/**
 * Comprueba usuario y contraseña. Devuelve el usuario si son correctos, o null.
 * Se comparan firmas (de igual largo) y se hace el mismo trabajo exista o no el
 * usuario, para que el tiempo de respuesta no dé pistas.
 */
export async function credencialesCorrectas(
  usuario: string,
  contrasena: string,
): Promise<NombreUsuario | null> {
  const secreto = secretoDeFirma();
  if (!secreto) return null;
  const nombre = usuario.trim().toLowerCase();
  const existe = esUsuario(nombre);
  const real = existe ? contrasenaDe(nombre) : null;
  // Si el usuario no existe o está desactivado, se compara contra un valor al
  // azar: el resultado es "incorrecto", pero tarda lo mismo.
  const referencia = real ?? crypto.randomUUID();
  const [a, b] = await Promise.all([firmar(contrasena, secreto), firmar(referencia, secreto)]);
  const coincide = igualesTiempoConstante(a, b);
  return coincide && existe && real !== null ? nombre : null;
}

/** Crea el valor de la cookie: "usuario.vencimiento.firma". */
export async function crearTokenSesion(usuario: NombreUsuario): Promise<string> {
  const secreto = secretoDeFirma();
  if (!secreto) throw new Error("Falta configurar AUTH_SECRET (mínimo 32 caracteres).");
  const vence = Math.floor(Date.now() / 1000) + DURACION_SESION_SEGUNDOS;
  return `${usuario}.${vence}.${await firmar(`${usuario}.${vence}`, secreto)}`;
}

/**
 * Lee la cookie y devuelve su usuario si la firma es válida, no venció y el
 * usuario sigue activo (con contraseña configurada). Si no, null.
 */
export async function usuarioDelToken(token: string | undefined): Promise<NombreUsuario | null> {
  const secreto = secretoDeFirma();
  if (!token || !secreto) return null;
  const [usuario, vence, firma] = token.split(".");
  if (!usuario || !vence || !firma || !/^\d+$/.test(vence)) return null;
  if (!esUsuario(usuario) || contrasenaDe(usuario) === null) return null;
  if (Number(vence) < Math.floor(Date.now() / 1000)) return null;
  const valida = igualesTiempoConstante(firma, await firmar(`${usuario}.${vence}`, secreto));
  return valida ? usuario : null;
}

/** Verifica que la cookie de sesión sea válida. */
export async function tokenSesionValido(token: string | undefined): Promise<boolean> {
  return (await usuarioDelToken(token)) !== null;
}

/** Devuelve el usuario de un pedido leyendo su cookie, o null si no hay sesión válida. */
export async function usuarioDePedido(request: Request): Promise<NombreUsuario | null> {
  const cookies = request.headers.get("cookie") ?? "";
  const valor = cookies
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_SESION}=`))
    ?.slice(COOKIE_SESION.length + 1);
  return usuarioDelToken(valor ? decodeURIComponent(valor) : undefined);
}
