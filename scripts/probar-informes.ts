// Prueba del módulo de informes guardados contra la base real, sin usar
// Firecrawl ni Claude.
// Uso: npm run probar:informes
//
// Guarda un informe inventado, lo busca en la lista, lo vuelve a leer y al
// final lo borra (la app no permite borrar; solo esta prueba limpia lo suyo).
// Nunca muestra DATABASE_URL.
import { existsSync } from "node:fs";
import { db } from "@/lib/db";
import type { Informe } from "@/lib/esquema";
import {
  contarInformesDe,
  esIdValido,
  guardarInforme,
  listarInformes,
  obtenerInforme,
} from "@/lib/informes";

if (existsSync(".env")) process.loadEnvFile(".env"); // lee el .env como lo hace Next.js

const RUBRO_PRUEBA = "Rubro de prueba (probar-informes)";
const AUTOR_PRUEBA = "autor-de-prueba"; // no es un usuario real de la app
let fallas = 0;

function revisar(descripcion: string, ok: boolean) {
  console.log(`${ok ? "✔" : "✘"} ${descripcion}`);
  if (!ok) fallas++;
}

const datoVacio = {
  valor: "no encontrado",
  urlFuente: null,
  cita: "",
  leidoEn: null,
  verificacion: "no_encontrado" as const,
};

const informePrueba: Informe = {
  rubro: RUBRO_PRUEBA,
  contexto: "Contexto inventado para la prueba",
  generadoEn: new Date().toISOString(),
  modelo: "modelo-de-prueba",
  competidores: ["Competidor A", "Competidor B"].map((nombre) => ({
    nombre,
    urlSitio: "https://prueba-informes.invalid",
    propuestaDeValor: datoVacio,
    funcionalidades: [],
    precios: [],
    paginasLeidas: [],
  })),
  recomendacion: {
    texto: "Recomendación de prueba con acentos: ñandú, café.",
    criterio: "mejor relación calidad-precio",
    criterioPorDefecto: true,
  },
  supuestosDeLaApp: ["Supuesto de la app"],
  supuestosDelModelo: ["Supuesto del modelo"],
  costos: { creditosFirecrawl: 0, tokensEntrada: 0, tokensSalida: 0, dolaresClaude: null },
};

async function main() {
  // 1) Guardar
  const antes = await contarInformesDe(AUTOR_PRUEBA);
  const idCreado = await guardarInforme(informePrueba, AUTOR_PRUEBA);
  revisar("Al guardar se recibe un id con formato válido", esIdValido(idCreado));
  revisar("El conteo del autor sube en 1", (await contarInformesDe(AUTOR_PRUEBA)) === antes + 1);

  // 2) Aparece primero en la lista (es el más nuevo)
  const lista = await listarInformes();
  const resumen = lista.find((r) => r.id === idCreado);
  revisar("El informe aparece en la lista", resumen !== undefined);
  revisar("La lista va del más nuevo al más viejo", lista[0]?.id === idCreado);
  revisar(
    "El resumen trae rubro y nombres de competidores",
    resumen?.rubro === RUBRO_PRUEBA && resumen.competidores.join(",") === "Competidor A,Competidor B",
  );
  revisar("El resumen trae el autor", resumen?.creadoPor === AUTOR_PRUEBA);

  // 3) Leerlo de nuevo da exactamente lo mismo que se guardó
  const leido = await obtenerInforme(idCreado);
  revisar(
    "El informe leído es idéntico al guardado",
    JSON.stringify(ordenar(leido?.informe)) === JSON.stringify(ordenar(informePrueba)),
  );
  revisar("El informe leído trae el autor", leido?.creadoPor === AUTOR_PRUEBA);

  // 4) Ids que no existen o con formato inválido
  revisar(
    "Un id inexistente devuelve null",
    (await obtenerInforme("00000000-0000-4000-8000-000000000000")) === null,
  );
  revisar("Un id con formato inválido devuelve null sin error", (await obtenerInforme("no-es-un-id")) === null);
}

/** Copia con las claves ordenadas (la base puede devolverlas en otro orden). */
function ordenar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor && typeof valor === "object") {
    return Object.fromEntries(
      Object.keys(valor)
        .sort()
        .map((k) => [k, ordenar((valor as Record<string, unknown>)[k])]),
    );
  }
  return valor;
}

main()
  .catch((error: unknown) => {
    fallas++;
    console.error(`✘ Error: ${error instanceof Error ? error.message : "desconocido"}`);
  })
  .finally(async () => {
    try {
      await db()`DELETE FROM informes WHERE rubro = ${RUBRO_PRUEBA}`;
      await db().end();
    } catch {
      // si no hubo conexión, no hay nada que limpiar
    }
    console.log(fallas === 0 ? "\nTodo OK." : `\n${fallas} prueba(s) con problemas.`);
    process.exitCode = fallas === 0 ? 0 : 1;
  });
