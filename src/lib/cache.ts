// Caché de las páginas leídas con Firecrawl.
//
// Es el ÚNICO módulo que sabe dónde se guarda la caché. El resto de la app
// solo usa obtener() y guardar(). Para cambiar el almacenamiento (por
// ejemplo, a otro servicio) alcanza con reescribir este archivo.
//
// Regla de "reciente": una copia sirve si tiene menos de CACHE_TTL_HOURS horas
// (24 por defecto). Si es más vieja, obtener() responde null y la app vuelve a
// leer la página.
import { conBase, db } from "@/lib/db";

export type PaginaEnCache = {
  url: string;
  markdown: string;
  leidoEn: Date;
};

const HORAS_POR_DEFECTO = 24;

/** Horas durante las que una copia se considera reciente. */
export function horasDeVigencia(): number {
  const valor = Number(process.env.CACHE_TTL_HOURS);
  return Number.isFinite(valor) && valor > 0 ? valor : HORAS_POR_DEFECTO;
}

/**
 * Normaliza la URL para usarla como clave: la misma página escrita de formas
 * apenas distintas ("…/precios" y "…/precios/") cuenta como una sola.
 */
export function claveDeUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    u.hash = ""; // "#seccion" no cambia la página
    u.hostname = u.hostname.toLowerCase();
    let texto = u.toString();
    if (u.pathname !== "/" && texto.endsWith("/")) texto = texto.slice(0, -1);
    return texto;
  } catch {
    return url.trim();
  }
}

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

/**
 * Devuelve la copia guardada de una URL si es reciente, o null si no hay copia
 * o si está vencida.
 */
export async function obtener(url: string): Promise<PaginaEnCache | null> {
  await asegurarTabla();
  const clave = claveDeUrl(url);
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

  return { url: clave, markdown: fila.markdown, leidoEn };
}

/** Guarda (o reemplaza) la copia de una URL con su fecha de lectura. */
export async function guardar(
  url: string,
  markdown: string,
  leidoEn: Date = new Date(),
): Promise<void> {
  await asegurarTabla();
  const clave = claveDeUrl(url);
  await conBase("guardar en la caché", () =>
    db()`
      INSERT INTO cache_paginas (url, markdown, leido_en)
      VALUES (${clave}, ${markdown}, ${leidoEn.toISOString()}::timestamptz)
      ON CONFLICT (url) DO UPDATE
        SET markdown = EXCLUDED.markdown, leido_en = EXCLUDED.leido_en
    `,
  );
}
