// Conexión a la base de datos Postgres (Neon).
//
// - La dirección y la contraseña de la base vienen de DATABASE_URL, que vive
//   solo en el .env (en tu compu) y en el panel de Vercel (en producción).
// - Nunca se muestra DATABASE_URL: los errores se reemplazan por mensajes
//   genéricos que no incluyen la cadena de conexión.
// - Solo el servidor importa este archivo; el navegador no lo recibe.
import postgres from "postgres";

type ClienteSql = ReturnType<typeof postgres>;

// En desarrollo, Next.js recarga los archivos al guardar. Guardamos la
// conexión en una variable global para no abrir una nueva en cada recarga.
const global = globalThis as typeof globalThis & { __radarSql?: ClienteSql };

export class ErrorBaseDeDatos extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorBaseDeDatos";
  }
}

/** Devuelve el cliente de la base (lo crea la primera vez). */
export function db(): ClienteSql {
  if (global.__radarSql) return global.__radarSql;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new ErrorBaseDeDatos(
      "Falta configurar DATABASE_URL (la conexión a la base de datos).",
    );
  }

  global.__radarSql = postgres(url, {
    ssl: "require", // Neon exige conexión cifrada
    max: 5, // pocas conexiones: en Vercel cada copia de la app abre las suyas
    idle_timeout: 20, // cierra conexiones sin uso a los 20 s
    connect_timeout: 15,
    prepare: false, // compatible con el "pooler" de conexiones de Neon
    onnotice: false, // no llena la consola con avisos informativos de Postgres
  });
  return global.__radarSql;
}

/**
 * Ejecuta una operación de base de datos y, si falla, la convierte en un error
 * con un mensaje en español que no incluye datos de conexión.
 */
export async function conBase<T>(descripcion: string, operacion: () => Promise<T>): Promise<T> {
  try {
    return await operacion();
  } catch (error) {
    if (error instanceof ErrorBaseDeDatos) throw error;
    const codigo =
      typeof error === "object" && error !== null && "code" in error
        ? ` (código ${String((error as { code: unknown }).code)})`
        : "";
    throw new ErrorBaseDeDatos(`No se pudo ${descripcion} en la base de datos${codigo}.`);
  }
}
