// Caché de lo que trae Firecrawl: las páginas leídas y el listado de páginas
// de cada sitio.
//
// Es el ÚNICO módulo que sabe dónde se guarda la caché. El resto de la app
// solo usa obtener()/guardar() y obtenerMapa()/guardarMapa(). Para cambiar el
// almacenamiento (por ejemplo, a otro servicio) alcanza con reescribir este
// archivo.
//
// Regla de "reciente": una copia sirve si tiene menos de CACHE_TTL_HOURS horas
// (24 por defecto). Si es más vieja, se responde null y la app vuelve a leer.
import { conBase, db } from "@/lib/db";

export type PaginaEnCache = {
  url: string;
  markdown: string;
  leidoEn: Date;
};

export type EnlaceDelSitio = { url: string; titulo?: string; descripcion?: string };
export type MapaEnCache = { enlaces: EnlaceDelSitio[]; leidoEn: Date };

const HORAS_POR_DEFECTO = 24;

/** Horas durante las que una copia se considera reciente. */
export function horasDeVigencia(): number {
  const valor = Number(process.env.CACHE_TTL_HOURS);
  return Number.isFinite(valor) && valor > 0 ? valor : HORAS_POR_DEFECTO;
}

/**
 * Normaliza la URL para usarla como clave: la misma página escrita de formas
 * apenas distintas ("…/precios", "…/precios/" o "…/precios#seccion") cuenta
 * como una sola.
 */
export function claveDeUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    let texto = u.toString();
    if (u.pathname !== "/" && texto.endsWith("/")) texto = texto.slice(0, -1);
    return texto;
  } catch {
    return url.trim();
  }
}

// ── Acceso a la tabla (uso interno) ───────────────────────────────────────

// La tabla se crea sola la primera vez (si ya existe, no hace nada).
let tablaLista: Promise<void> | null = null;
function asegurarTabla(): Promise<void> {
  tablaLista ??= conBase("preparar la tabla de caché", async () => {
    await db()`
      CREATE TABLE IF NOT EXISTS cache_paginas (
        url       text        PRIMARY KEY,
        markdown  text        NOT NULL,
        leido_en  timestamptz NOT NULL
      )
    `;
  }).catch((error) => {
    tablaLista = null; // si falló, se reintenta en el próximo uso
    throw error;
  });
  return tablaLista;
}

async function obtenerPorClave(
  clave: string,
): Promise<{ markdown: string; leidoEn: Date } | null> {
  await asegurarTabla();
  const filas = await conBase("leer la caché", () =>
    db()<{ markdown: string; leido_en: Date }[]>`
      SELECT markdown, leido_en FROM cache_paginas WHERE url = ${clave}
    `,
  );
  const fila = filas[0];
  if (!fila) return null;

  const leidoEn = new Date(fila.leido_en);
  const edadHoras = (Date.now() - leidoEn.getTime()) / 3_600_000;
  if (edadHoras > horasDeVigencia()) return null;
  return { markdown: fila.markdown, leidoEn };
}

async function guardarPorClave(clave: string, contenido: string, leidoEn: Date): Promise<void> {
  await asegurarTabla();
  await conBase("guardar en la caché", () =>
    db()`
      INSERT INTO cache_paginas (url, markdown, leido_en)
      VALUES (${clave}, ${contenido}, ${leidoEn.toISOString()}::timestamptz)
      ON CONFLICT (url) DO UPDATE
        SET markdown = EXCLUDED.markdown, leido_en = EXCLUDED.leido_en
    `,
  );
}

// ── Páginas leídas ────────────────────────────────────────────────────────

/** Devuelve la copia guardada de una página si es reciente, o null. */
export async function obtener(url: string): Promise<PaginaEnCache | null> {
  const clave = claveDeUrl(url);
  const copia = await obtenerPorClave(clave);
  return copia ? { url: clave, ...copia } : null;
}

/** Guarda (o reemplaza) la copia de una página con su fecha de lectura. */
export async function guardar(
  url: string,
  markdown: string,
  leidoEn: Date = new Date(),
): Promise<void> {
  await guardarPorClave(claveDeUrl(url), markdown, leidoEn);
}

// ── Listado de páginas de un sitio (resultado de "map") ──────────────────
// Se guarda en la misma tabla, con una clave que empieza con "mapa::" para
// no confundirla con una página. El contenido es la lista en formato JSON.

const claveDeMapa = (urlSitio: string) => `mapa::${claveDeUrl(urlSitio)}`;

/** Devuelve el listado de páginas guardado de un sitio, si es reciente. */
export async function obtenerMapa(urlSitio: string): Promise<MapaEnCache | null> {
  const copia = await obtenerPorClave(claveDeMapa(urlSitio));
  if (!copia) return null;
  try {
    return { enlaces: JSON.parse(copia.markdown) as EnlaceDelSitio[], leidoEn: copia.leidoEn };
  } catch {
    return null; // copia dañada: se vuelve a pedir
  }
}

/** Guarda el listado de páginas de un sitio. */
export async function guardarMapa(
  urlSitio: string,
  enlaces: EnlaceDelSitio[],
  leidoEn: Date = new Date(),
): Promise<void> {
  await guardarPorClave(claveDeMapa(urlSitio), JSON.stringify(enlaces), leidoEn);
}
