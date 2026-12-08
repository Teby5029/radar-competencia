// Prueba de un análisis completo (Firecrawl + caché + Claude), sin pantalla.
// Uso: npm run probar:analisis -- <archivo.json>
// El archivo tiene el mismo formato que el formulario:
//   { "rubro": "...", "contexto": "...", "competidores": [{ "nombre": "...", "url": "..." }], "forzarLectura": false }
//
// ATENCIÓN: gasta créditos de Firecrawl (las páginas que no estén en caché) y
// tokens de la API de Anthropic. Guarda el informe completo en un JSON aparte.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generarInforme } from "@/lib/analisis";
import { describirErrorClaude } from "@/lib/claude";
import { db } from "@/lib/db";
import type { Dato } from "@/lib/esquema";
import { analisisSchema, erroresPorCampo } from "@/lib/validacion";

if (existsSync(".env")) process.loadEnvFile(".env");

const archivo = process.argv[2];
if (!archivo) {
  console.error("Uso: npm run probar:analisis -- <archivo.json>");
  process.exit(1);
}

const marca: Record<Dato["verificacion"], string> = {
  verificado: "✔",
  no_encontrado: "·",
  cita_no_hallada: "?",
  fuente_desconocida: "✘",
};
const mostrar = (d: Dato) => `${marca[d.verificacion]} ${d.valor}`;

async function main() {
  const validado = analisisSchema.safeParse(JSON.parse(readFileSync(archivo, "utf8")));
  if (!validado.success) {
    console.error("Datos inválidos:", erroresPorCampo(validado.error));
    process.exitCode = 1;
    return;
  }

  const inicio = Date.now();
  const informe = await generarInforme(validado.data, (m) =>
    console.log(`  [${((Date.now() - inicio) / 1000).toFixed(0).padStart(3)} s] ${m}`),
  );

  console.log(`\n══ ${informe.rubro} — ${informe.contexto || "(sin contexto)"} ══`);
  for (const c of informe.competidores) {
    console.log(`\n▶ ${c.nombre} (${c.paginasLeidas.length} páginas)`);
    console.log(`  Propuesta de valor: ${mostrar(c.propuestaDeValor)}`);
    console.log(`  Funcionalidades:`);
    c.funcionalidades.forEach((f) => console.log(`    ${mostrar(f)}`));
    console.log(`  Precios:`);
    if (c.precios.length === 0) console.log("    (ningún precio publicado)");
    for (const p of c.precios) {
      console.log(`    • ${p.nombrePlan}`);
      console.log(`        regular: ${mostrar(p.precioRegular)} | promo: ${mostrar(p.precioPromocional)}`);
      console.log(`        vigencia: ${mostrar(p.vigenciaPromocion)} | impuestos: ${mostrar(p.impuestos)}`);
    }
  }

  const r = informe.recomendacion;
  console.log(`\n══ Recomendación (criterio: ${r.criterio}${r.criterioPorDefecto ? ", por defecto" : ""}) ══`);
  console.log(`  ${r.texto}`);
  console.log(`  (${r.texto.length} caracteres)`);

  console.log("\n══ Supuestos y aclaraciones ══");
  [...informe.supuestosDeLaApp, ...informe.supuestosDelModelo].forEach((s) => console.log(`  - ${s}`));

  const datos = informe.competidores.flatMap((c) => [
    c.propuestaDeValor,
    ...c.funcionalidades,
    ...c.precios.flatMap((p) => [p.precioRegular, p.precioPromocional, p.vigenciaPromocion, p.condiciones, p.moneda, p.impuestos]),
  ]);
  const cuenta = (v: Dato["verificacion"]) => datos.filter((d) => d.verificacion === v).length;
  console.log("\n══ Verificación de datos ══");
  console.log(`  ✔ verificados: ${cuenta("verificado")}  · no encontrados: ${cuenta("no_encontrado")}  ? cita no hallada: ${cuenta("cita_no_hallada")}  ✘ fuente desconocida: ${cuenta("fuente_desconocida")}`);
  for (const d of datos.filter((x) => x.verificacion === "cita_no_hallada" || x.verificacion === "fuente_desconocida")) {
    console.log(`    ${marca[d.verificacion]} "${d.valor}" — cita: "${d.cita}" — ${d.urlFuente}`);
  }

  console.log("\n══ Costos ══");
  console.log(`  Modelo: ${informe.modelo}`);
  console.log(`  Firecrawl: ${informe.costos.creditosFirecrawl} créditos`);
  console.log(`  Claude: ${informe.costos.tokensEntrada.toLocaleString("es-AR")} tokens de entrada + ${informe.costos.tokensSalida.toLocaleString("es-AR")} de salida ≈ US$${informe.costos.dolaresClaude?.toFixed(3) ?? "?"}`);
  console.log(`  Tiempo total: ${((Date.now() - inicio) / 1000).toFixed(0)} s`);

  const salida = join(tmpdir(), `radar-informe-${Date.now()}.json`);
  writeFileSync(salida, JSON.stringify(informe, null, 2));
  console.log(`\nInforme completo: ${salida}`);
}

main()
  .catch((e: unknown) => {
    console.error(`✘ Error: ${describirErrorClaude(e)}`);
    process.exitCode = 1;
  })
  .finally(() => db().end().catch(() => undefined));
