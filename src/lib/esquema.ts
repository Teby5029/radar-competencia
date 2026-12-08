// Formato de la matriz comparativa.
//
// Hay dos niveles:
// 1. "RespuestaModelo": lo que Claude tiene que devolver (formato fijo, se
//    valida automáticamente). Claude no informa fechas: las pone la app, que
//    sabe cuándo se leyó cada página.
// 2. "Informe": la matriz final que ve el usuario, con fecha de lectura y
//    verificación de cada dato. La V2 (informes guardados) puede guardar este
//    mismo objeto tal cual.
import { z } from "zod";

export const NO_ENCONTRADO = "no encontrado";

/** Largo máximo de la recomendación de compra, en caracteres. */
export const MAX_CARACTERES_RECOMENDACION = 400;

// ── Lo que devuelve Claude ────────────────────────────────────────────────

const datoModelo = z.object({
  valor: z
    .string()
    .describe(`El dato tal como lo publica el sitio, o "${NO_ENCONTRADO}" si no aparece.`),
  url_fuente: z
    .string()
    .describe(
      "URL exacta de la página leída de donde salió el dato. Si no se encontró, la página donde debería estar (o vacío si no hay ninguna).",
    ),
  cita: z
    .string()
    .describe(
      "Fragmento copiado textualmente de esa página que respalda el valor (máximo 200 caracteres). Vacío si el dato no se encontró.",
    ),
});

const planModelo = z.object({
  nombre_plan: z.string().describe("Nombre del plan, paquete o producto tal como figura en el sitio."),
  precio_regular: datoModelo,
  precio_promocional: datoModelo,
  vigencia_promocion: datoModelo.describe("Hasta cuándo o por cuánto tiempo rige la promoción."),
  condiciones: datoModelo.describe("Requisitos o letra chica: zona, permanencia, forma de pago, tipo de cliente, etc."),
  moneda: datoModelo,
  impuestos: datoModelo.describe("Si el precio incluye o no impuestos, según el sitio."),
});

const competidorModelo = z.object({
  competidor: z.string().describe("Nombre del competidor tal como lo cargó el usuario."),
  propuesta_de_valor: datoModelo.describe("Qué promete y a quién, en una o dos frases."),
  funcionalidades: z
    .array(datoModelo)
    .describe("Funcionalidades o características principales (hasta 8), una por elemento."),
  precios: z
    .array(planModelo)
    .describe("Planes con precio publicados (hasta 6). Lista vacía si no se publica ningún precio."),
});

export const respuestaModeloSchema = z.object({
  competidores: z.array(competidorModelo),
  recomendacion: z
    .string()
    .describe(
      `Recomendación de compra o contratación según el criterio indicado, basada solo en los datos de la matriz. Máximo ${MAX_CARACTERES_RECOMENDACION} caracteres.`,
    ),
  supuestos_y_aclaraciones: z
    .array(z.string())
    .describe("Todo lo que condiciona la comparación: zona, tipo de cliente, promociones, datos faltantes, diferencias de alcance entre competidores."),
});

export type DatoModelo = z.infer<typeof datoModelo>;
export type RespuestaModelo = z.infer<typeof respuestaModeloSchema>;

// ── El informe final ──────────────────────────────────────────────────────

/** Resultado de comprobar un dato contra la página leída. */
export type Verificacion =
  | "verificado" // la cita aparece en la página indicada
  | "no_encontrado" // el sitio no publica el dato
  | "cita_no_hallada" // la página existe pero la cita no aparece textual
  | "fuente_desconocida"; // la URL no es ninguna de las páginas leídas

export type Dato = {
  valor: string;
  urlFuente: string | null;
  cita: string;
  /** Fecha en que se leyó la página de origen (ISO), si se conoce. */
  leidoEn: string | null;
  verificacion: Verificacion;
};

export type Plan = {
  nombrePlan: string;
  precioRegular: Dato;
  precioPromocional: Dato;
  vigenciaPromocion: Dato;
  condiciones: Dato;
  moneda: Dato;
  impuestos: Dato;
};

export type CompetidorInforme = {
  nombre: string;
  urlSitio: string;
  propuestaDeValor: Dato;
  funcionalidades: Dato[];
  precios: Plan[];
  paginasLeidas: { url: string; titulo?: string; leidoEn: string; origen: "cache" | "firecrawl" }[];
};

export type Informe = {
  rubro: string;
  contexto: string;
  generadoEn: string;
  modelo: string;
  competidores: CompetidorInforme[];
  /** Recomendación de compra o contratación (va después de los precios). */
  recomendacion: {
    texto: string;
    /** Criterio que se usó (el del usuario o el de por defecto). */
    criterio: string;
    criterioPorDefecto: boolean;
  };
  /** Supuestos detectados por la app (páginas fallidas, caché, contexto faltante…). */
  supuestosDeLaApp: string[];
  /** Supuestos y aclaraciones que agregó Claude a partir de las páginas. */
  supuestosDelModelo: string[];
  costos: {
    creditosFirecrawl: number;
    tokensEntrada: number;
    tokensSalida: number;
    /** Costo aproximado de Claude en dólares, según el precio de lista del modelo. */
    dolaresClaude: number | null;
  };
};

// ── Mensajes que la ruta /api/analizar envía en vivo (una línea JSON cada uno) ──

export type MensajeAnalisis =
  | { tipo: "avance"; mensaje: string }
  | { tipo: "latido" } // mantiene viva la conexión mientras no hay novedades
  // id: el informe quedó guardado. Sin id: no se pudo guardar (avisoGuardado dice por qué).
  | { tipo: "resultado"; informe: Informe; id?: string; avisoGuardado?: string }
  | { tipo: "error"; mensaje: string };
