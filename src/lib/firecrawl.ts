// Lectura de los sitios de los competidores con Firecrawl.
//
// Flujo para cada competidor:
// 1. "map": pide el listado de páginas del sitio (o lo toma de la caché).
// 2. Elige hasta 5 páginas relevantes (ver seleccion-paginas.ts).
// 3. "scrape": lee cada página y la devuelve como markdown (o la toma de la caché).
//
// Este archivo usa la caché solo a través de las funciones de cache.ts; nunca
// toca la base directamente. FIRECRAWL_API_KEY se usa solo en el servidor y
// nunca aparece en mensajes de error.
import Firecrawl from "@mendable/firecrawl-js";
import {
  claveDeUrl,
  guardar,
  guardarMapa,
  obtener,
  obtenerMapa,
  type EnlaceDelSitio,
} from "@/lib/cache";
import { MAX_PAGINAS_POR_SITIO, elegirPaginas } from "@/lib/seleccion-paginas";

/** Menos caracteres que esto (sin contar el título) = página casi vacía. */
const MINIMO_CARACTERES_UTILES = 400;
/** Cuántas páginas casi vacías se pueden reemplazar por sitio (cada una gasta 1 crédito más). */
const MAX_REEMPLAZOS = 2;

export type OrigenDato = "cache" | "firecrawl";

export type PaginaLeida = {
  url: string;
  titulo?: string;
  markdown: string;
  /** Cuándo se leyó realmente el contenido (no cuándo lo pidió la app). */
  leidoEn: Date;
  origen: OrigenDato;
};

export type PaginaFallida = { url: string; motivo: string };

export type ResultadoSitio = {
  urlSitio: string;
  paginas: PaginaLeida[];
  fallidas: PaginaFallida[];
  /** Páginas leídas pero descartadas por tener muy poco contenido. */
  descartadas: PaginaFallida[];
  listado: { origen: OrigenDato; leidoEn: Date; cantidad: number } | null;
  /** Aviso si no se pudo listar el sitio (en ese caso se lee solo la URL de inicio). */
  avisoListado?: string;
  /** Créditos de Firecrawl gastados en este sitio (0 si todo salió de la caché). */
  creditosUsados: number;
};

export type OpcionesLectura = {
  /** Ignora las copias guardadas (las nuestras y las de Firecrawl) y vuelve a leer. */
  forzar?: boolean;
  /** Palabras del rubro y el contexto, para elegir mejor las páginas. */
  palabrasDelUsuario?: Set<string>;
};

// ── Cliente ───────────────────────────────────────────────────────────────

let clienteFirecrawl: Firecrawl | null = null;
function cliente(): Firecrawl {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("Falta configurar FIRECRAWL_API_KEY.");
  clienteFirecrawl ??= new Firecrawl({ apiKey, timeoutMs: 60_000, maxRetries: 2 });
  return clienteFirecrawl;
}

/** Mensaje de error en español, sin datos sensibles. */
function describirError(error: unknown): string {
  const estado =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : undefined;
  const clave = process.env.FIRECRAWL_API_KEY;
  const ocultar = (texto: string) => (clave ? texto.split(clave).join("[oculto]") : texto);

  switch (estado) {
    case 401:
      return "Firecrawl rechazó la clave de acceso (FIRECRAWL_API_KEY).";
    case 402:
      return "La cuenta de Firecrawl no tiene créditos suficientes.";
    case 403:
      return "El sitio no permitió la lectura.";
    case 408:
      return "La página tardó demasiado en responder.";
    case 429:
      return "Firecrawl está limitando los pedidos (demasiados a la vez). Probá de nuevo en un rato.";
  }
  const mensaje = error instanceof Error ? ocultar(error.message) : "error desconocido";
  return `No se pudo leer la página (${mensaje.slice(0, 200)}).`;
}

// ── Operaciones ───────────────────────────────────────────────────────────

/** Listado de páginas de un sitio, desde la caché o desde Firecrawl ("map"). */
async function listarSitio(urlSitio: string, forzar: boolean) {
  if (!forzar) {
    const copia = await obtenerMapa(urlSitio);
    if (copia) return { enlaces: copia.enlaces, leidoEn: copia.leidoEn, origen: "cache" as const, creditos: 0 };
  }
  const respuesta = await cliente().map(urlSitio, {
    limit: 500,
    sitemap: "include",
    includeSubdomains: false,
    ignoreQueryParameters: true,
  });
  const enlaces: EnlaceDelSitio[] = respuesta.links.map((l) => ({
    url: l.url,
    titulo: l.title,
    descripcion: l.description,
  }));
  const leidoEn = new Date();
  await guardarMapa(urlSitio, enlaces, leidoEn);
  return { enlaces, leidoEn, origen: "firecrawl" as const, creditos: 1 };
}

/** Lee una página: primero busca en la caché; si no está o está vencida, la pide a Firecrawl. */
export async function leerPagina(
  url: string,
  forzar = false,
): Promise<{ pagina: PaginaLeida; creditos: number }> {
  if (!forzar) {
    const copia = await obtener(url);
    if (copia) {
      return {
        pagina: {
          url: copia.url,
          titulo: tituloDesdeMarkdown(copia.markdown),
          markdown: copia.markdown,
          leidoEn: copia.leidoEn,
          origen: "cache",
        },
        creditos: 0,
      };
    }
  }

  const doc = await cliente().scrape(url, {
    formats: ["markdown"],
    onlyMainContent: true, // saca menús y pies de página repetidos
    blockAds: true,
    timeout: 45_000,
    ...(forzar ? { maxAge: 0 } : {}), // forzar = tampoco usar la copia de Firecrawl
  });
  const markdown = doc.markdown?.trim() ?? "";
  if (!markdown) throw new Error("La página no tiene contenido legible.");

  const meta = doc.metadata ?? {};
  // Si Firecrawl devolvió una copia suya, la fecha real es la de esa copia.
  const leidoEn =
    meta.cacheState === "hit" && meta.cachedAt ? new Date(meta.cachedAt) : new Date();
  // Si la página no empieza con un título, le agregamos el que informa Firecrawl,
  // así queda guardado en la caché y el título siempre sale del mismo lugar.
  const tituloMeta = meta.title?.trim();
  const contenido =
    tituloMeta && !markdown.startsWith("# ") ? `# ${tituloMeta}\n\n${markdown}` : markdown;
  const titulo = tituloDesdeMarkdown(contenido);

  await guardar(url, contenido, leidoEn);
  return {
    pagina: { url: claveDeUrl(url), titulo, markdown: contenido, leidoEn, origen: "firecrawl" },
    creditos: typeof meta.creditsUsed === "number" ? meta.creditsUsed : 1,
  };
}

function tituloDesdeMarkdown(markdown: string): string | undefined {
  return markdown.match(/^#\s+(.+)$/m)?.[1]?.trim();
}

/** Ejecuta tareas con un máximo de `limite` a la vez (para no saturar Firecrawl). */
async function conLimite<T, R>(items: T[], limite: number, tarea: (item: T) => Promise<R>) {
  const resultados: R[] = new Array(items.length);
  let siguiente = 0;
  const trabajadores = Array.from({ length: Math.min(limite, items.length) }, async () => {
    while (siguiente < items.length) {
      const i = siguiente++;
      resultados[i] = await tarea(items[i]);
    }
  });
  await Promise.all(trabajadores);
  return resultados;
}

/**
 * Investiga el sitio de un competidor: lista sus páginas, elige las más
 * relevantes y las lee. Nunca lanza error por una página suelta: las que fallan
 * quedan en `fallidas` para informarlas en "Supuestos y aclaraciones".
 */
export async function investigarSitio(
  urlSitio: string,
  opciones: OpcionesLectura = {},
): Promise<ResultadoSitio> {
  const forzar = Boolean(opciones.forzar);
  let creditosUsados = 0;
  let listado: ResultadoSitio["listado"] = null;
  let avisoListado: string | undefined;
  let urls: string[];

  try {
    const mapa = await listarSitio(urlSitio, forzar);
    creditosUsados += mapa.creditos;
    listado = { origen: mapa.origen, leidoEn: mapa.leidoEn, cantidad: mapa.enlaces.length };
    // Pedimos algunas de más: son las reservas para reemplazar páginas casi vacías.
    urls = elegirPaginas(
      urlSitio,
      mapa.enlaces,
      opciones.palabrasDelUsuario,
      MAX_PAGINAS_POR_SITIO + MAX_REEMPLAZOS,
    );
  } catch (error) {
    avisoListado = `No se pudo obtener el listado de páginas del sitio: ${describirError(error)} Se leyó solo la página de inicio.`;
    urls = [claveDeUrl(urlSitio)];
  }

  const inicio = claveDeUrl(urlSitio);
  const principales = urls.slice(0, MAX_PAGINAS_POR_SITIO);
  const reservas = urls.slice(MAX_PAGINAS_POR_SITIO);
  const paginas: PaginaLeida[] = [];
  const fallidas: PaginaFallida[] = [];
  const descartadas: PaginaFallida[] = [];

  /** Lee una página y la clasifica. Devuelve true si quedó como página útil. */
  async function procesar(url: string): Promise<boolean> {
    try {
      const { pagina, creditos } = await leerPagina(url, forzar);
      creditosUsados += creditos;
      const utiles = pagina.markdown.replace(/^#s+.*$/m, "").trim().length;
      // La de inicio se conserva siempre: suele tener la propuesta de valor.
      if (utiles < MINIMO_CARACTERES_UTILES && pagina.url !== inicio) {
        descartadas.push({ url, motivo: `Tenía muy poco contenido (${utiles} caracteres).` });
        return false;
      }
      paginas.push(pagina);
      return true;
    } catch (error) {
      fallidas.push({ url, motivo: describirError(error) });
      return false;
    }
  }

  await conLimite(principales, 2, procesar);

  // Reemplazar las páginas casi vacías por las siguientes de la lista.
  let pendientes = descartadas.length;
  for (const url of reservas) {
    if (pendientes === 0) break;
    if (await procesar(url)) pendientes--;
  }

  // Mantener el orden de la elección (inicio primero).
  paginas.sort((a, b) => urls.indexOf(a.url) - urls.indexOf(b.url));
  return { urlSitio, paginas, fallidas, descartadas, listado, avisoListado, creditosUsados };
}

/** Créditos que le quedan a la cuenta de Firecrawl (para las pruebas). */
export async function creditosRestantes(): Promise<number | null> {
  try {
    return (await cliente().getCreditUsage()).remainingCredits;
  } catch {
    return null;
  }
}
