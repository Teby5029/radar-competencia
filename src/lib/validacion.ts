// Reglas de los datos que carga el usuario para un análisis.
// Este archivo lo usan la pantalla (para avisar rápido) y el servidor (que es
// la validación que no se puede saltear). Así las reglas están en un solo lugar.
import { z } from "zod";

// Mensajes genéricos de zod en español (los específicos los escribimos abajo).
z.config(z.locales.es());

export const MIN_COMPETIDORES = 2;
export const MAX_COMPETIDORES = 4;

/** Criterio de la recomendación de compra cuando el usuario no indica otro. */
export const CRITERIO_POR_DEFECTO = "mejor relación calidad-precio";

// Si el usuario escribe "ejemplo.com" sin "https://", se lo agregamos.
function agregarProtocolo(valor: unknown) {
  if (typeof valor !== "string") return valor;
  const limpio = valor.trim();
  if (limpio === "" || /^[a-z][a-z0-9+.-]*:\/\//i.test(limpio)) return limpio;
  return `https://${limpio}`;
}

const competidorSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Escribí el nombre del competidor.")
    .max(100, "El nombre puede tener hasta 100 caracteres."),
  url: z.preprocess(
    agregarProtocolo,
    z
      .string()
      .min(1, "Escribí la URL del sitio.")
      .pipe(z.httpUrl("La URL no es válida. Ejemplo: https://www.ejemplo.com")),
  ),
});

export const analisisSchema = z
  .object({
    rubro: z
      .string()
      .trim()
      .min(2, "Escribí el producto o rubro a analizar.")
      .max(200, "El rubro puede tener hasta 200 caracteres."),
    contexto: z
      .string()
      .trim()
      .max(500, "El contexto puede tener hasta 500 caracteres.")
      .default(""),
    // Criterio para la recomendación de compra. Si queda vacío, se usa
    // CRITERIO_POR_DEFECTO.
    criterio: z
      .string()
      .trim()
      .max(200, "El criterio puede tener hasta 200 caracteres.")
      .default(""),
    competidores: z
      .array(competidorSchema)
      .min(MIN_COMPETIDORES, `Cargá al menos ${MIN_COMPETIDORES} competidores.`)
      .max(MAX_COMPETIDORES, `Podés cargar hasta ${MAX_COMPETIDORES} competidores.`),
    forzarLectura: z.boolean().default(false),
  })
  // Dos competidores con el mismo sitio darían una comparación sin sentido.
  .superRefine((datos, ctx) => {
    const vistos = new Map<string, number>();
    datos.competidores.forEach((c, i) => {
      const clave = c.url.toLowerCase().replace(/\/+$/, "");
      if (vistos.has(clave)) {
        ctx.addIssue({
          code: "custom",
          path: ["competidores", i, "url"],
          message: "Esta URL ya está cargada en otro competidor.",
        });
      } else {
        vistos.set(clave, i);
      }
    });
  });

/** Datos de un análisis ya validados y limpios. */
export type DatosAnalisis = z.output<typeof analisisSchema>;

/**
 * Convierte los errores de zod en un objeto { "ruta.del.campo": "mensaje" },
 * por ejemplo { "competidores.1.url": "La URL no es válida..." }.
 * Si un campo tiene varios errores, queda el primero.
 */
export function erroresPorCampo(error: z.ZodError): Record<string, string> {
  const errores: Record<string, string> = {};
  for (const issue of error.issues) {
    // Si el error no corresponde a un campo (el pedido entero está mal), se usa "general".
    const clave = issue.path.length > 0 ? issue.path.join(".") : "general";
    if (!(clave in errores)) errores[clave] = issue.message;
  }
  return errores;
}
