// Prueba del módulo de caché contra la base real, sin usar Firecrawl.
// Uso: npm run probar:cache
//
// Usa una URL inventada (dominio .invalid, que no existe en internet) y al
// final borra lo que creó. Nunca muestra DATABASE_URL.
import { existsSync } from "node:fs";
import { claveDeUrl, guardar, horasDeVigencia, obtener } from "@/lib/cache";
import { db } from "@/lib/db";

if (existsSync(".env")) process.loadEnvFile(".env"); // lee el .env como lo hace Next.js

const URL_PRUEBA = "https://prueba-cache.invalid/pagina-de-prueba";
let fallas = 0;

function revisar(descripcion: string, ok: boolean) {
  console.log(`${ok ? "✔" : "✘"} ${descripcion}`);
  if (!ok) fallas++;
}

async function main() {
  console.log(`Vigencia configurada: ${horasDeVigencia()} horas\n`);

  // 1) Guardar una copia nueva y leerla
  await guardar(URL_PRUEBA, "# Página de prueba\nContenido de ejemplo.");
  const reciente = await obtener(URL_PRUEBA);
  revisar("Una copia recién guardada sale de la caché", reciente !== null);
  revisar(
    "El contenido leído es el mismo que se guardó",
    reciente?.markdown === "# Página de prueba\nContenido de ejemplo.",
  );
  revisar(
    "La fecha de lectura es de hace segundos",
    reciente !== null && Date.now() - reciente.leidoEn.getTime() < 60_000,
  );

  // 2) La misma URL escrita distinto cuenta como la misma página
  const variante = await obtener(`${URL_PRUEBA}/#seccion`);
  revisar('".../" y "#seccion" usan la misma copia', variante !== null);

  // 3) Una copia más vieja que la vigencia no se reutiliza
  const vieja = new Date(Date.now() - (horasDeVigencia() + 1) * 3_600_000);
  await guardar(URL_PRUEBA, "contenido viejo", vieja);
  revisar("Una copia vencida NO sale de la caché", (await obtener(URL_PRUEBA)) === null);

  // 4) Volver a guardar reemplaza la copia vencida
  await guardar(URL_PRUEBA, "contenido nuevo");
  revisar("Al volver a leer, la copia nueva reemplaza a la vieja",
    (await obtener(URL_PRUEBA))?.markdown === "contenido nuevo");

  // 5) Una URL que nunca se guardó no está en la caché
  revisar("Una URL nunca leída no está en la caché",
    (await obtener("https://prueba-cache.invalid/otra")) === null);
}

main()
  .catch((error: unknown) => {
    fallas++;
    console.error(`✘ Error: ${error instanceof Error ? error.message : "desconocido"}`);
  })
  .finally(async () => {
    try {
      await db()`DELETE FROM cache_paginas WHERE url = ${claveDeUrl(URL_PRUEBA)}`;
      await db().end();
    } catch {
      // si no hubo conexión, no hay nada que limpiar
    }
    console.log(fallas === 0 ? "\nTodo OK." : `\n${fallas} prueba(s) con problemas.`);
    process.exitCode = fallas === 0 ? 0 : 1;
  });
