// Coordina un análisis completo:
// 1. Lee los sitios de los competidores (Firecrawl + caché).
// 2. Le pide la matriz a Claude.
// 3. Verifica cada dato contra las páginas leídas y le agrega la fecha de lectura.
// 4. Suma los supuestos que la app detecta por su cuenta.
import { claveDeUrl, horasDeVigencia } from "@/lib/cache";
import { armarMatriz } from "@/lib/claude";
import {
  MAX_CARACTERES_RECOMENDACION,
  NO_ENCONTRADO,
  type Dato,
  type DatoModelo,
  type Informe,
  type Plan,
  type Verificacion,
} from "@/lib/esquema";
import { investigarSitio, type PaginaLeida, type ResultadoSitio } from "@/lib/firecrawl";
import { palabrasDelUsuario } from "@/lib/seleccion-paginas";
import { CRITERIO_POR_DEFECTO, type DatosAnalisis } from "@/lib/validacion";

/** Avisos de avance para mostrar en pantalla mientras corre el análisis. */
export type Avance = (mensaje: string) => void;

const fechaCorta = (d: Date) => d.toISOString().slice(0, 10);

/** Texto comparable: minúsculas, sin acentos, sin marcas de markdown y con espacios simples. */
function comparable(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[*_~`#|>\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Ejecuta tareas con un máximo de `limite` a la vez. */
async function conLimite<T, R>(items: T[], limite: number, tarea: (item: T, i: number) => Promise<R>) {
  const resultados: R[] = new Array(items.length);
  let siguiente = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, items.length) }, async () => {
      while (siguiente < items.length) {
        const i = siguiente++;
        resultados[i] = await tarea(items[i], i);
      }
    }),
  );
  return resultados;
}

/**
 * Convierte un dato de Claude en un dato del informe: le agrega la fecha de
 * lectura de su página y comprueba que la cita esté realmente en esa página.
 */
function verificarDato(
  dato: DatoModelo,
  paginas: Map<string, PaginaLeida>,
  textos: Map<string, string>,
): Dato {
  const noEncontrado = comparable(dato.valor) === NO_ENCONTRADO || dato.valor.trim() === "";
  const clave = dato.url_fuente.trim() ? claveDeUrl(dato.url_fuente) : "";
  const pagina = clave ? paginas.get(clave) : undefined;
  const base = {
    valor: noEncontrado ? NO_ENCONTRADO : dato.valor.trim(),
    urlFuente: pagina?.url ?? (clave || null),
    cita: noEncontrado ? "" : dato.cita.trim(),
    leidoEn: pagina ? pagina.leidoEn.toISOString() : null,
  };

  let verificacion: Verificacion;
  if (noEncontrado) verificacion = "no_encontrado";
  else if (!pagina) verificacion = "fuente_desconocida";
  else {
    const cita = comparable(base.cita);
    const texto = comparable(textos.get(pagina.url) ?? pagina.markdown);
    verificacion = cita.length >= 3 && texto.includes(cita) ? "verificado" : "cita_no_hallada";
  }
  return { ...base, verificacion };
}

/**
 * Asegura que la recomendación no pase del máximo: si es más larga, la corta
 * en la última oración completa que entra (o en la última palabra, si no hay).
 */
export function acotarRecomendacion(texto: string): { texto: string; recortada: boolean } {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= MAX_CARACTERES_RECOMENDACION) return { texto: limpio, recortada: false };

  const inicio = limpio.slice(0, MAX_CARACTERES_RECOMENDACION);
  const finDeOracion = Math.max(inicio.lastIndexOf(". "), inicio.lastIndexOf("; "));
  if (finDeOracion > MAX_CARACTERES_RECOMENDACION / 2) {
    return { texto: inicio.slice(0, finDeOracion + 1), recortada: true };
  }
  const corte = inicio.slice(0, MAX_CARACTERES_RECOMENDACION - 1);
  const espacio = corte.lastIndexOf(" ");
  return { texto: (espacio > 0 ? corte.slice(0, espacio) : corte).trimEnd() + "…", recortada: true };
}

/** Supuestos que la app conoce sin necesidad de Claude. */
function supuestosDeLaApp(
  datos: DatosAnalisis,
  sitios: { nombre: string; resultado: ResultadoSitio }[],
  recortadas: string[],
): string[] {
  const s: string[] = [];
  if (!datos.contexto.trim()) {
    s.push(
      "No se indicó contexto de comparación (zona, segmento, tipo de cliente). Los datos corresponden a lo que cada sitio publica en general.",
    );
  }
  for (const { nombre, resultado } of sitios) {
    if (resultado.avisoListado) s.push(`${nombre}: ${resultado.avisoListado}`);
    for (const f of resultado.fallidas) s.push(`${nombre}: no se pudo leer ${f.url}. ${f.motivo}`);
    if (resultado.paginas.length === 0) {
      s.push(`${nombre}: no se pudo leer ninguna página del sitio; sus datos figuran como "${NO_ENCONTRADO}".`);
    }
  }
  const todas = sitios.flatMap((x) => x.resultado.paginas);
  const deCache = todas.filter((p) => p.origen === "cache");
  if (deCache.length > 0) {
    const masVieja = new Date(Math.min(...deCache.map((p) => p.leidoEn.getTime())));
    s.push(
      `${deCache.length} de ${todas.length} páginas se tomaron de la caché (copias de menos de ${horasDeVigencia()} h; la más antigua es del ${fechaCorta(masVieja)}). Para leerlas de nuevo, marcá "Forzar lectura nueva".`,
    );
  }
  if (recortadas.length > 0) {
    s.push(
      `${recortadas.length} página(s) muy largas se analizaron solo en su primera parte: ${recortadas.join(", ")}.`,
    );
  }
  s.push(
    "Los datos reflejan lo que cada sitio publica al momento de la lectura; no se verificaron contra cobertura, disponibilidad ni condiciones particulares de cada cliente.",
  );
  return s;
}

export async function generarInforme(datos: DatosAnalisis, avance: Avance = () => {}): Promise<Informe> {
  const palabras = palabrasDelUsuario(datos.rubro, datos.contexto);

  // 1) Leer los sitios (de a dos competidores a la vez, para no saturar Firecrawl).
  const sitios = await conLimite(datos.competidores, 2, async (c) => {
    avance(`Leyendo el sitio de ${c.nombre}…`);
    const resultado = await investigarSitio(c.url, { forzar: datos.forzarLectura, palabrasDelUsuario: palabras });
    avance(`Sitio de ${c.nombre}: ${resultado.paginas.length} páginas leídas.`);
    return { nombre: c.nombre, urlSitio: c.url, resultado };
  });

  // 2) Pedirle la matriz a Claude.
  avance("Armando la matriz comparativa con Claude…");
  const criterioPorDefecto = !datos.criterio.trim();
  const criterio = criterioPorDefecto ? CRITERIO_POR_DEFECTO : datos.criterio.trim();
  const modelo = await armarMatriz(
    datos.rubro,
    datos.contexto,
    criterio,
    sitios.map((s) => ({
      nombre: s.nombre,
      urlSitio: s.urlSitio,
      paginas: s.resultado.paginas.map((p) => ({ url: p.url, leidoEn: p.leidoEn, markdown: p.markdown })),
    })),
  );

  // 3) Verificar cada dato contra las páginas de su competidor.
  avance("Verificando las fuentes de cada dato…");
  const competidores = sitios.map((sitio, i) => {
    const delModelo =
      modelo.respuesta.competidores.find((c) => comparable(c.competidor) === comparable(sitio.nombre)) ??
      modelo.respuesta.competidores[i];
    const paginas = new Map(sitio.resultado.paginas.map((p) => [p.url, p]));
    const v = (d: DatoModelo) => verificarDato(d, paginas, modelo.textosEnviados);
    const vacio: DatoModelo = { valor: NO_ENCONTRADO, url_fuente: "", cita: "" };

    const precios: Plan[] = (delModelo?.precios ?? []).map((p) => ({
      nombrePlan: p.nombre_plan,
      precioRegular: v(p.precio_regular),
      precioPromocional: v(p.precio_promocional),
      vigenciaPromocion: v(p.vigencia_promocion),
      condiciones: v(p.condiciones),
      moneda: v(p.moneda),
      impuestos: v(p.impuestos),
    }));

    return {
      nombre: sitio.nombre,
      urlSitio: sitio.urlSitio,
      propuestaDeValor: v(delModelo?.propuesta_de_valor ?? vacio),
      funcionalidades: (delModelo?.funcionalidades ?? []).map(v),
      precios,
      paginasLeidas: sitio.resultado.paginas.map((p) => ({
        url: p.url,
        titulo: p.titulo,
        leidoEn: p.leidoEn.toISOString(),
        origen: p.origen,
      })),
    };
  });

  // 4) Recomendación: criterio usado y control de largo.
  const recomendacion = acotarRecomendacion(modelo.respuesta.recomendacion);
  const supuestos = supuestosDeLaApp(datos, sitios, modelo.recortadas);
  if (criterioPorDefecto) {
    supuestos.push(
      `La recomendación de compra usa el criterio por defecto ("${CRITERIO_POR_DEFECTO}") porque no se indicó otro.`,
    );
  }
  if (recomendacion.recortada) {
    supuestos.push(
      `La recomendación superaba los ${MAX_CARACTERES_RECOMENDACION} caracteres y se acortó.`,
    );
  }

  return {
    rubro: datos.rubro,
    contexto: datos.contexto,
    generadoEn: new Date().toISOString(),
    modelo: modelo.modelo,
    competidores,
    recomendacion: { texto: recomendacion.texto, criterio, criterioPorDefecto },
    supuestosDeLaApp: supuestos,
    supuestosDelModelo: modelo.respuesta.supuestos_y_aclaraciones,
    costos: {
      creditosFirecrawl: sitios.reduce((t, s) => t + s.resultado.creditosUsados, 0),
      tokensEntrada: modelo.tokensEntrada,
      tokensSalida: modelo.tokensSalida,
      dolaresClaude: modelo.dolares,
    },
  };
}
