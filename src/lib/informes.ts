// Informes guardados: cada análisis terminado queda guardado para volver a
// verlo sin llamar de nuevo a Firecrawl ni a Claude.
//
// Es el ÚNICO módulo que sabe dónde se guardan los informes (igual que
// cache.ts con la caché). El resto de la app solo usa guardarInforme(),
// listarInformes(), obtenerInforme() y contarInformesDe(). Para cambiar el
// almacenamiento alcanza con reescribir este archivo.
//
// Los informes no se borran desde la app (decisión de la V2). Todos los
// usuarios ven todos los informes; cada uno guarda quién lo creó.
import { conBase, db } from "@/lib/db";
import type { Informe } from "@/lib/esquema";

/** Lo que muestra la lista de informes guardados (sin el informe completo). */
export type ResumenInforme = {
  id: string;
  creadoEn: string;
  rubro: string;
  competidores: string[];
  /** Usuario que lo creó, o null en los informes anteriores a los usuarios. */
  creadoPor: string | null;
};

export type InformeGuardado = { informe: Informe; creadoPor: string | null };

// Los id son UUID al azar: así los links no se pueden adivinar ni recorrer.
const FORMATO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Indica si un texto tiene la forma de un id de informe. */
export function esIdValido(id: string): boolean {
  return FORMATO_ID.test(id);
}

// ── Tabla (uso interno) ───────────────────────────────────────────────────

// La tabla se crea sola la primera vez (si ya existe, no hace nada). Es una
// tabla nueva: no toca la de la caché.
let tablaLista: Promise<void> | null = null;
function asegurarTabla(): Promise<void> {
  tablaLista ??= conBase("preparar la tabla de informes", async () => {
    await db()`
      CREATE TABLE IF NOT EXISTS informes (
        id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        creado_en     timestamptz NOT NULL DEFAULT now(),
        rubro         text        NOT NULL,
        competidores  text[]      NOT NULL,
        informe       jsonb       NOT NULL
      )
    `;
    // Columna agregada después (cambio aditivo: los informes que ya existían
    // quedan con creado_por vacío).
    await db()`ALTER TABLE informes ADD COLUMN IF NOT EXISTS creado_por text`;
  }).catch((error) => {
    tablaLista = null; // si falló, se reintenta en el próximo uso
    throw error;
  });
  return tablaLista;
}

// ── Funciones públicas ────────────────────────────────────────────────────

/** Guarda un informe a nombre de un usuario y devuelve su id. */
export async function guardarInforme(informe: Informe, usuario: string): Promise<string> {
  await asegurarTabla();
  const filas = await conBase("guardar el informe", () =>
    db()<{ id: string }[]>`
      INSERT INTO informes (rubro, competidores, informe, creado_por)
      VALUES (
        ${informe.rubro},
        ${informe.competidores.map((c) => c.nombre)},
        ${db().json(JSON.parse(JSON.stringify(informe)))},
        ${usuario}
      )
      RETURNING id
    `,
  );
  return filas[0].id;
}

/** Lista los informes guardados, del más nuevo al más viejo. */
export async function listarInformes(limite = 200): Promise<ResumenInforme[]> {
  await asegurarTabla();
  const filas = await conBase("leer la lista de informes", () =>
    db()<{ id: string; creado_en: Date; rubro: string; competidores: string[]; creado_por: string | null }[]>`
      SELECT id, creado_en, rubro, competidores, creado_por
      FROM informes
      ORDER BY creado_en DESC
      LIMIT ${limite}
    `,
  );
  return filas.map((f) => ({
    id: f.id,
    creadoEn: new Date(f.creado_en).toISOString(),
    rubro: f.rubro,
    competidores: f.competidores,
    creadoPor: f.creado_por,
  }));
}

/** Devuelve un informe guardado y su autor, o null si no existe. */
export async function obtenerInforme(id: string): Promise<InformeGuardado | null> {
  if (!esIdValido(id)) return null;
  await asegurarTabla();
  const filas = await conBase("leer el informe", () =>
    db()<{ informe: Informe; creado_por: string | null }[]>`
      SELECT informe, creado_por FROM informes WHERE id = ${id}
    `,
  );
  const fila = filas[0];
  return fila ? { informe: fila.informe, creadoPor: fila.creado_por } : null;
}

/** Cuántos informes creó un usuario (para el límite del usuario de demostración). */
export async function contarInformesDe(usuario: string): Promise<number> {
  await asegurarTabla();
  const filas = await conBase("contar los informes", () =>
    db()<{ total: number }[]>`
      SELECT count(*)::int AS total FROM informes WHERE creado_por = ${usuario}
    `,
  );
  return filas[0]?.total ?? 0;
}
