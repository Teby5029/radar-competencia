// Informes guardados: cada análisis terminado queda guardado para volver a
// verlo sin llamar de nuevo a Firecrawl ni a Claude.
//
// Es el ÚNICO módulo que sabe dónde se guardan los informes (igual que
// cache.ts con la caché). El resto de la app solo usa guardarInforme(),
// listarInformes() y obtenerInforme(). Para cambiar el almacenamiento alcanza
// con reescribir este archivo.
//
// Los informes no se borran desde la app (decisión de la V2).
import { conBase, db } from "@/lib/db";
import type { Informe } from "@/lib/esquema";

/** Lo que muestra la lista de informes guardados (sin el informe completo). */
export type ResumenInforme = {
  id: string;
  creadoEn: string;
  rubro: string;
  competidores: string[];
};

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
  }).catch((error) => {
    tablaLista = null; // si falló, se reintenta en el próximo uso
    throw error;
  });
  return tablaLista;
}

// ── Funciones públicas ────────────────────────────────────────────────────

/** Guarda un informe y devuelve su id. */
export async function guardarInforme(informe: Informe): Promise<string> {
  await asegurarTabla();
  const filas = await conBase("guardar el informe", () =>
    db()<{ id: string }[]>`
      INSERT INTO informes (rubro, competidores, informe)
      VALUES (
        ${informe.rubro},
        ${informe.competidores.map((c) => c.nombre)},
        ${db().json(JSON.parse(JSON.stringify(informe)))}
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
    db()<{ id: string; creado_en: Date; rubro: string; competidores: string[] }[]>`
      SELECT id, creado_en, rubro, competidores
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
  }));
}

/** Devuelve un informe guardado, o null si no existe. */
export async function obtenerInforme(id: string): Promise<Informe | null> {
  if (!esIdValido(id)) return null;
  await asegurarTabla();
  const filas = await conBase("leer el informe", () =>
    db()<{ informe: Informe }[]>`SELECT informe FROM informes WHERE id = ${id}`,
  );
  return filas[0]?.informe ?? null;
}
