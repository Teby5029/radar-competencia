// Elige qué páginas de un sitio leer, a partir del listado que devuelve
// Firecrawl ("map").
//
// Sirve para cualquier rubro: solo usa palabras genéricas (en español y en
// inglés) que suelen aparecer en las páginas de precios, planes, productos y
// funcionalidades. No nombra empresas ni productos concretos.
import { claveDeUrl, type EnlaceDelSitio } from "@/lib/cache";

export const MAX_PAGINAS_POR_SITIO = 5;

// Palabras que indican precios: las más importantes después de las del usuario.
const PALABRAS_PRECIO = [
  "precio", "precios", "pricing", "price", "prices", "tarifa", "tarifas", "abono",
  "abonos", "costo", "costos", "cost", "cotiza", "cotizacion", "suscripcion",
  "subscription", "membresia", "membership",
];

// Palabras que indican planes o paquetes (suelen tener precios).
const PALABRAS_PLAN = ["plan", "planes", "plans", "paquete", "paquetes", "packages", "bundles"];

// Promociones: pueden tener precios, pero suelen ser páginas sueltas y pobres.
const PALABRAS_PROMO = [
  "promocion", "promociones", "promo", "promos", "oferta", "ofertas", "offer", "offers",
  "descuento", "descuentos", "discount", "discounts",
];

// Palabras que indican productos, funcionalidades o propuesta de valor.
const PALABRAS_PRODUCTO = [
  "producto", "productos", "product", "products", "servicio", "servicios",
  "service", "services", "caracteristica", "caracteristicas", "feature", "features",
  "funcionalidad", "funcionalidades", "solucion", "soluciones", "solution", "solutions",
  "beneficio", "beneficios", "benefit", "benefits", "como-funciona", "how-it-works",
  "comparar", "compare", "comparativa", "nosotros", "about", "por-que", "why",
];

// Páginas que no aportan a la comparación.
const PALABRAS_EXCLUIDAS = [
  "login", "ingresar", "iniciar-sesion", "signin", "sign-in", "signup", "sign-up",
  "registro", "register", "mi-cuenta", "account", "cuenta", "carrito", "cart",
  "checkout", "privacidad", "privacy", "terminos", "terms", "legales", "legal",
  "cookies", "trabaja", "careers", "empleo", "jobs", "prensa", "press", "blog",
  "noticias", "news", "ayuda/", "help/", "soporte/", "support/", "contacto",
  "contact", "mapa-del-sitio", "sitemap", "tag/", "author/", "autor/",
  "notificacion", "notificaciones", "notifications",
];

// Rutas para quien ya es cliente ("/mi-cuenta", "/mi-factura", "/my-account"...).
const RUTA_DE_CLIENTE = /^\/(mi|mis|my)[-_/]/;

// Si una palabra aparece en más de esta proporción de títulos/descripciones, es
// texto repetido del sitio (por ejemplo, el nombre de la empresa) y no se cuenta.
const PROPORCION_TEXTO_REPETIDO = 0.3;

// Archivos que no son páginas para leer.
const EXTENSIONES_EXCLUIDAS = /\.(jpe?g|png|gif|svg|webp|ico|css|js|json|xml|zip|rar|mp4|mp3|woff2?)$/i;

/** Pasa a minúsculas y saca acentos: "Características" → "caracteristicas". */
function normalizar(texto: string): string {
  // "NFD" separa cada letra de su acento; después se borran los acentos sueltos.
  return texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

/** Divide un texto en palabras sueltas ("planes-anuales/basico" → planes, anuales, basico). */
function palabrasDe(texto: string): Set<string> {
  return new Set(normalizar(texto).split(/[^a-z0-9]+/).filter(Boolean));
}

function mismoSitio(a: URL, b: URL): boolean {
  const sinWww = (h: string) => h.toLowerCase().replace(/^www\./, "");
  return sinWww(a.hostname) === sinWww(b.hostname);
}

function contieneAlguna(palabras: Set<string>, lista: string[]): number {
  return lista.filter((p) => !p.includes("-") && palabras.has(p)).length;
}

// Palabras comunes que no ayudan a elegir páginas.
const PALABRAS_VACIAS = new Set([
  "para", "como", "entre", "sobre", "desde", "hasta", "segun", "cada", "todo", "todos",
  "este", "esta", "estos", "estas", "otro", "otra", "otros", "otras", "with", "from",
  "that", "this", "your", "zona", "tipo", "cliente", "clientes", "segmento", "dato", "datos",
]);

/**
 * Palabras útiles del rubro y del contexto que escribió el usuario
 * (por ejemplo "software de facturación para pymes" → software, facturacion, pymes).
 * Así la elección se adapta a cada análisis sin depender de ningún rubro en el código.
 */
export function palabrasDelUsuario(...textos: string[]): Set<string> {
  const resultado = new Set<string>();
  for (const palabra of palabrasDe(textos.join(" "))) {
    if (palabra.length >= 4 && !PALABRAS_VACIAS.has(palabra) && !/^\d+$/.test(palabra)) {
      resultado.add(palabra);
    }
  }
  return resultado;
}

// Una descripción real es corta; las largas suelen ser el menú o el pie de página
// copiados, que nombran todo el sitio y confunden la elección.
const LARGO_MAXIMO_DESCRIPCION = 200;

const descripcionUtil = (e: EnlaceDelSitio) =>
  e.descripcion && e.descripcion.length <= LARGO_MAXIMO_DESCRIPCION ? e.descripcion : "";
const textoDe = (e: EnlaceDelSitio) => `${e.titulo ?? ""} ${descripcionUtil(e)}`;

/** Palabras que se repiten en muchas páginas del sitio (no sirven para distinguirlas). */
function palabrasRepetidas(enlaces: EnlaceDelSitio[]): Set<string> {
  const conteo = new Map<string, number>();
  for (const e of enlaces) {
    for (const p of palabrasDe(textoDe(e))) conteo.set(p, (conteo.get(p) ?? 0) + 1);
  }
  const limite = Math.max(3, enlaces.length * PROPORCION_TEXTO_REPETIDO);
  return new Set([...conteo].filter(([, n]) => n > limite).map(([p]) => p));
}

/** Puntaje de relevancia de una página: más alto = más útil para el informe. */
function puntaje(
  enlace: EnlaceDelSitio,
  ruta: string,
  delUsuario: Set<string>,
  repetidas: Set<string>,
): number {
  const rutaNormal = normalizar(ruta);
  const enRuta = palabrasDe(ruta);
  const sinRepetidas = (texto: string) =>
    new Set([...palabrasDe(texto)].filter((p) => !repetidas.has(p)));
  const enTitulo = sinRepetidas(enlace.titulo ?? "");
  const enDescripcion = sinRepetidas(descripcionUtil(enlace));
  // En el texto, el título cuenta entero y la descripción, la mitad.
  const pesoEnTexto = (p: string) => (enTitulo.has(p) ? 1 : enDescripcion.has(p) ? 0.5 : 0);
  const enTexto = (lista: Iterable<string>) =>
    [...lista].filter((p) => !p.includes("-")).reduce((suma, p) => suma + pesoEnTexto(p), 0);

  // Palabras con guion ("como-funciona") se buscan como texto dentro de la ruta.
  const compuestas = [...PALABRAS_PRECIO, ...PALABRAS_PRODUCTO].filter(
    (p) => p.includes("-") && rutaNormal.includes(p),
  ).length;

  // Pesos: lo que pidió el usuario > precios > planes > productos > promociones.
  // (En la ruta de la URL pesa más que en el título, porque es más confiable.)
  const delUsuarioEnRuta = [...delUsuario].filter((p) => enRuta.has(p)).length;
  let total =
    delUsuarioEnRuta * 8 +
    enTexto(delUsuario) * 3 +
    contieneAlguna(enRuta, PALABRAS_PRECIO) * 10 +
    enTexto(PALABRAS_PRECIO) * 4 +
    contieneAlguna(enRuta, PALABRAS_PLAN) * 6 +
    enTexto(PALABRAS_PLAN) * 2 +
    contieneAlguna(enRuta, PALABRAS_PRODUCTO) * 3 +
    enTexto(PALABRAS_PRODUCTO) * 1 +
    contieneAlguna(enRuta, PALABRAS_PROMO) * 2 +
    enTexto(PALABRAS_PROMO) * 1 +
    compuestas * 3;

  // Las páginas muy profundas suelen ser detalles sueltos: se penalizan un poco.
  const profundidad = ruta.split("/").filter(Boolean).length;
  total -= Math.max(0, profundidad - 2) * 1.5;
  return total;
}

function excluida(ruta: string): boolean {
  const r = normalizar(ruta);
  if (EXTENSIONES_EXCLUIDAS.test(r) || RUTA_DE_CLIENTE.test(r)) return true;
  const palabras = palabrasDe(r);
  return PALABRAS_EXCLUIDAS.some((p) =>
    p.endsWith("/") ? r.includes(`/${p}`) : p.includes("-") ? r.includes(p) : palabras.has(p),
  );
}

/**
 * Todas las páginas candidatas del mismo sitio con su puntaje, de mayor a menor.
 * (Se exporta para poder revisar el criterio en las pruebas.)
 */
export function rankingDePaginas(
  urlInicio: string,
  enlaces: EnlaceDelSitio[],
  delUsuario: Set<string> = new Set(),
): { clave: string; valor: number }[] {
  const inicio = new URL(urlInicio);
  const repetidas = palabrasRepetidas(enlaces);
  return enlaces
    .flatMap((enlace) => {
      try {
        const u = new URL(enlace.url);
        if (!/^https?:$/.test(u.protocol) || !mismoSitio(u, inicio)) return [];
        const ruta = decodeURIComponent(u.pathname);
        if (excluida(ruta)) return [];
        return [{ clave: claveDeUrl(u.toString()), valor: puntaje(enlace, ruta, delUsuario, repetidas) }];
      } catch {
        return [];
      }
    })
    .filter((c) => c.valor > 0)
    .sort((a, b) => b.valor - a.valor);
}

/**
 * Elige hasta `maximo` URLs: siempre la de inicio (suele tener la propuesta de
 * valor) y después las de mayor puntaje del mismo sitio.
 * `delUsuario` son las palabras del rubro y el contexto (ver palabrasDelUsuario).
 */
export function elegirPaginas(
  urlInicio: string,
  enlaces: EnlaceDelSitio[],
  delUsuario: Set<string> = new Set(),
  maximo: number = MAX_PAGINAS_POR_SITIO,
): string[] {
  const elegidas = [claveDeUrl(urlInicio)];
  const vistas = new Set(elegidas);

  for (const c of rankingDePaginas(urlInicio, enlaces, delUsuario)) {
    if (elegidas.length >= maximo) break;
    if (vistas.has(c.clave)) continue;
    vistas.add(c.clave);
    elegidas.push(c.clave);
  }
  return elegidas;
}
