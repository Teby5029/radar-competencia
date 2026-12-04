// Sesión con contraseña compartida.
//
// Cómo funciona, en simple:
// - Quien escribe la contraseña correcta recibe una "cookie" (un dato que el
//   navegador guarda y manda en cada pedido) con una fecha de vencimiento y una
//   firma.
// - La firma se calcula con AUTH_SECRET, que solo conoce el servidor. Si alguien
//   modifica la cookie o inventa una, la firma no coincide y se rechaza.
// - Se usa la criptografía que ya viene incluida en Node (Web Crypto): no hace
//   falta instalar nada.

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

/** Indica si la app tiene configurados la contraseña y el secreto. */
export function accesoConfigurado(): boolean {
  return Boolean(process.env.APP_PASSWORD) && secretoDeFirma() !== null;
}

/**
 * Compara la contraseña escrita con APP_PASSWORD.
 * Se comparan las firmas de ambas (de igual largo) para que el tiempo de
 * respuesta no revele cuántos caracteres coinciden.
 */
export async function contrasenaCorrecta(escrita: string): Promise<boolean> {
  const real = process.env.APP_PASSWORD;
  const secreto = secretoDeFirma();
  if (!real || !secreto) return false;
  const [a, b] = await Promise.all([firmar(escrita, secreto), firmar(real, secreto)]);
  return igualesTiempoConstante(a, b);
}

/** Crea el valor de la cookie: "vencimiento.firma". */
export async function crearTokenSesion(): Promise<string> {
  const secreto = secretoDeFirma();
  if (!secreto) throw new Error("Falta configurar AUTH_SECRET (mínimo 32 caracteres).");
  const vence = Math.floor(Date.now() / 1000) + DURACION_SESION_SEGUNDOS;
  return `${vence}.${await firmar(String(vence), secreto)}`;
}

/** Verifica que la cookie tenga una firma válida y no esté vencida. */
export async function tokenSesionValido(token: string | undefined): Promise<boolean> {
  const secreto = secretoDeFirma();
  if (!token || !secreto) return false;
  const [vence, firma] = token.split(".");
  if (!vence || !firma || !/^\d+$/.test(vence)) return false;
  if (Number(vence) < Math.floor(Date.now() / 1000)) return false;
  return igualesTiempoConstante(firma, await firmar(vence, secreto));
}

/** Verifica la sesión de un pedido leyendo su cookie. */
export async function pedidoAutenticado(request: Request): Promise<boolean> {
  const cookies = request.headers.get("cookie") ?? "";
  const valor = cookies
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_SESION}=`))
    ?.slice(COOKIE_SESION.length + 1);
  return tokenSesionValido(valor ? decodeURIComponent(valor) : undefined);
}
