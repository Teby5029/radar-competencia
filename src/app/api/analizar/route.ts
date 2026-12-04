// Ruta del servidor que recibe el pedido de análisis.
// Por ahora (paso 3) solo valida los datos. En los pasos siguientes acá se
// llama a Firecrawl y a Claude.
import { analisisSchema, erroresPorCampo } from "@/lib/validacion";

export async function POST(request: Request) {
  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return Response.json(
      { mensaje: "El pedido no tiene un formato válido." },
      { status: 400 },
    );
  }

  // Validación del servidor: se aplica siempre, aunque la pantalla ya haya validado.
  const resultado = analisisSchema.safeParse(cuerpo);
  if (!resultado.success) {
    const errores = erroresPorCampo(resultado.error);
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

  return Response.json({
    mensaje:
      "Datos válidos. La lectura de sitios y el armado de la matriz se conectan en los próximos pasos.",
    datos: resultado.data,
  });
}
