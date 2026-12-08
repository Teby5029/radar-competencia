// Ruta del servidor que corre un análisis completo.
//
// Un análisis tarda uno o dos minutos, así que la respuesta se envía "en vivo":
// una línea de texto JSON por cada novedad (formato NDJSON).
//   {"tipo":"avance","mensaje":"Leyendo el sitio de X…"}
//   {"tipo":"latido"}                       ← mantiene viva la conexión
//   {"tipo":"resultado","informe":{...}}    ← al terminar bien
//   {"tipo":"error","mensaje":"..."}        ← si algo falla
// Las claves de API se usan solo acá, en el servidor; nunca viajan al navegador.
import { generarInforme } from "@/lib/analisis";
import { describirErrorClaude } from "@/lib/claude";
import { cupoDe } from "@/lib/cupo";
import type { MensajeAnalisis } from "@/lib/esquema";
import { guardarInforme } from "@/lib/informes";
import { usuarioDePedido } from "@/lib/sesion";
import { analisisSchema, erroresPorCampo } from "@/lib/validacion";

// Tiempo máximo de la ruta, en segundos. Vercel lo respeta al desplegar.
export const maxDuration = 300;

/** Cada cuántos milisegundos se manda un "latido" mientras no hay novedades. */
const INTERVALO_LATIDO_MS = 15_000;

export async function POST(request: Request) {
  const usuario = await usuarioDePedido(request);
  if (!usuario) {
    return Response.json(
      { mensaje: "Necesitás iniciar sesión." },
      { status: 401 },
    );
  }

  // Límite del usuario de demostración. Se controla acá, en el servidor, para
  // que no se pueda saltear desde el navegador.
  try {
    const cupo = await cupoDe(usuario);
    if (cupo && cupo.restantes <= 0) {
      return Response.json(
        {
          mensaje: `Este usuario de demostración ya creó todos los informes que tiene permitidos (${cupo.limite}). Podés seguir viendo los informes guardados.`,
        },
        { status: 403 },
      );
    }
  } catch (error) {
    return Response.json(
      { mensaje: error instanceof Error ? error.message : "No se pudo revisar el cupo de informes." },
      { status: 500 },
    );
  }

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return Response.json(
      { mensaje: "El pedido no tiene un formato válido." },
      { status: 400 },
    );
  }

  const validado = analisisSchema.safeParse(cuerpo);
  if (!validado.success) {
    const errores = erroresPorCampo(validado.error);
    return Response.json(
      {
        mensaje: errores.general
          ? "El pedido no tiene un formato válido."
          : "Revisá los datos marcados.",
        errores,
      },
      { status: 400 },
    );
  }

  const codificador = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controlador) {
      let cerrado = false;
      const enviar = (m: MensajeAnalisis) => {
        if (cerrado) return;
        try {
          controlador.enqueue(codificador.encode(JSON.stringify(m) + "\n"));
        } catch {
          cerrado = true; // el navegador cerró la conexión
        }
      };
      const latido = setInterval(
        () => enviar({ tipo: "latido" }),
        INTERVALO_LATIDO_MS,
      );

      try {
        const informe = await generarInforme(validado.data, (mensaje) =>
          enviar({ tipo: "avance", mensaje }),
        );

        // Se guarda para poder verlo después. Si el guardado falla, el informe
        // igual se entrega: el análisis ya se hizo (y se pagó).
        enviar({ tipo: "avance", mensaje: "Guardando el informe…" });
        try {
          const id = await guardarInforme(informe, usuario);
          enviar({ tipo: "resultado", informe, id });
        } catch (error) {
          const motivo = error instanceof Error ? error.message : "error desconocido";
          console.error("No se pudo guardar el informe:", motivo);
          enviar({
            tipo: "resultado",
            informe,
            avisoGuardado: `El informe no se pudo guardar (${motivo}). Descargalo si lo querés conservar.`,
          });
        }
      } catch (error) {
        // Mensaje en español y sin datos sensibles (claves, cadenas de conexión).
        console.error("Error en el análisis:", describirErrorClaude(error));
        enviar({ tipo: "error", mensaje: describirErrorClaude(error) });
      } finally {
        clearInterval(latido);
        if (!cerrado) controlador.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no", // evita que un proxy junte todo antes de enviarlo
    },
  });
}
