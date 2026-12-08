// Recibe usuario y contraseña. Si son correctos, entrega la cookie de sesión.
import {
  COOKIE_SESION,
  DURACION_SESION_SEGUNDOS,
  accesoConfigurado,
  credencialesCorrectas,
  crearTokenSesion,
} from "@/lib/sesion";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(request: Request) {
  if (!accesoConfigurado()) {
    // No se dice qué valor falta ni se muestra ninguno: solo los nombres de las variables.
    return Response.json(
      {
        mensaje:
          "La app no tiene configurado el acceso. Revisá las variables APP_PASSWORD y AUTH_SECRET.",
      },
      { status: 500 },
    );
  }

  let usuario = "";
  let contrasena = "";
  try {
    const cuerpo = await request.json();
    if (typeof cuerpo?.usuario === "string") usuario = cuerpo.usuario;
    if (typeof cuerpo?.contrasena === "string") contrasena = cuerpo.contrasena;
  } catch {
    // cuerpo inválido: se trata como usuario y contraseña vacíos
  }

  const usuarioValido = await credencialesCorrectas(usuario, contrasena);
  if (!usuarioValido) {
    await esperar(1000); // frena los intentos de adivinar la contraseña a la fuerza
    // No se dice cuál de los dos falló, para no dar pistas.
    return Response.json({ mensaje: "Usuario o contraseña incorrectos." }, { status: 401 });
  }

  const respuesta = Response.json({ ok: true });
  const atributos = [
    `${COOKIE_SESION}=${encodeURIComponent(await crearTokenSesion(usuarioValido))}`,
    "Path=/",
    `Max-Age=${DURACION_SESION_SEGUNDOS}`,
    "HttpOnly", // el código del navegador no puede leerla
    "SameSite=Lax", // no se envía desde otros sitios
  ];
  if (process.env.NODE_ENV === "production") atributos.push("Secure"); // solo por https
  respuesta.headers.append("Set-Cookie", atributos.join("; "));
  return respuesta;
}
