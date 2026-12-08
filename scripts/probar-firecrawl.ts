// Prueba de la lectura de UN sitio con Firecrawl y la caché.
// Uso: npm run probar:firecrawl -- <url> "<rubro y contexto>" [--forzar]
// Ejemplo: npm run probar:firecrawl -- https://www.ejemplo.com "software de facturación"
//
// Lee el sitio dos veces seguidas: la segunda tiene que salir de la caché y
// gastar 0 créditos. ATENCIÓN: la primera vez sí gasta créditos de Firecrawl.
import { existsSync } from "node:fs";
import { creditosRestantes, investigarSitio, type ResultadoSitio } from "@/lib/firecrawl";
import { palabrasDelUsuario } from "@/lib/seleccion-paginas";
import { db } from "@/lib/db";

if (existsSync(".env")) process.loadEnvFile(".env");

const args = process.argv.slice(2);
const forzar = args.includes("--forzar");
const [url, rubro = ""] = args.filter((a) => a !== "--forzar");
if (!url) {
  console.error('Uso: npm run probar:firecrawl -- <url> "<rubro y contexto>" [--forzar]');
  process.exit(1);
}

const fecha = (d: Date) => d.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

function mostrar(r: ResultadoSitio) {
  if (r.listado) {
    console.log(
      `  Listado del sitio: ${r.listado.cantidad} páginas (${r.listado.origen === "cache" ? "de la caché" : "de Firecrawl"}, ${fecha(r.listado.leidoEn)})`,
    );
  }
  if (r.avisoListado) console.log(`  ⚠ ${r.avisoListado}`);
  console.log("  Páginas leídas:");
  for (const p of r.paginas) {
    console.log(
      `   ${p.origen === "cache" ? "♻ caché    " : "⬇ Firecrawl"} ${p.url}\n` +
        `                 "${p.titulo ?? "(sin título)"}" · ${p.markdown.length.toLocaleString("es-AR")} caracteres · leída ${fecha(p.leidoEn)}`,
    );
  }
  for (const f of r.fallidas) console.log(`   ✘ ${f.url}\n                 ${f.motivo}`);
  for (const d of r.descartadas) {
    console.log(`   ↷ descartada ${d.url}\n                 ${d.motivo} Se reemplazó por la siguiente de la lista.`);
  }
  console.log(`  Créditos según la app: ${r.creditosUsados}`);
}

async function vuelta(numero: number, forzarLectura: boolean) {
  const antes = await creditosRestantes();
  const inicio = Date.now();
  const r = await investigarSitio(url, {
    forzar: forzarLectura,
    palabrasDelUsuario: palabrasDelUsuario(rubro),
  });
  const despues = await creditosRestantes();
  console.log(`\n== Vuelta ${numero}${forzarLectura ? " (forzando lectura nueva)" : ""} — ${((Date.now() - inicio) / 1000).toFixed(1)} s ==`);
  mostrar(r);
  if (antes !== null && despues !== null) {
    console.log(`  Créditos según Firecrawl: ${antes} → ${despues} (gastados: ${antes - despues})`);
  }
  return r;
}

async function main() {
  console.log(`Sitio: ${url}`);
  console.log(`Palabras del usuario: ${[...palabrasDelUsuario(rubro)].join(", ") || "(ninguna)"}`);
  const primera = await vuelta(1, forzar);
  const segunda = await vuelta(2, false);

  const todoDeCache = segunda.paginas.every((p) => p.origen === "cache") &&
    (segunda.listado?.origen ?? "cache") === "cache";
  console.log("\n== Resultado ==");
  console.log(`${primera.paginas.length > 0 ? "✔" : "✘"} Se leyeron ${primera.paginas.length} páginas`);
  console.log(`${todoDeCache && segunda.creditosUsados === 0 ? "✔" : "✘"} La segunda vuelta salió toda de la caché (0 créditos)`);
}

main()
  .catch((e: unknown) => {
    console.error(`✘ Error: ${e instanceof Error ? e.message : "desconocido"}`);
    process.exitCode = 1;
  })
  .finally(() => db().end().catch(() => undefined));
