# Radar de competencia

App web que investiga a los competidores de un producto o servicio y arma una
**matriz comparativa** (propuesta de valor, funcionalidades y precios) en la que
**cada dato indica la página de la que salió** y la fecha en que se leyó.

Proyecto del curso de AI Product Manager. Sirve para cualquier rubro: nada del
código ni de las instrucciones al modelo depende de una empresa concreta.

## Cómo funciona

La pantalla de inicio ofrece dos caminos: **Nuevo informe** o **Informes
guardados**. Desde el formulario, la lista y cada informe se puede volver al
inicio.

1. El usuario carga el producto o rubro, un contexto de comparación opcional
   (zona, segmento, tipo de cliente…), un criterio de recomendación opcional y
   entre 2 y 4 competidores con la URL de su sitio.
2. **Firecrawl** lista cada sitio, la app elige hasta 5 páginas relevantes
   (inicio, precios, planes, productos…) y las lee como texto (markdown).
3. Lo leído se guarda en una **caché** (Postgres) durante 24 h, para no gastar
   créditos al repetir un análisis. La opción "Forzar lectura nueva" la saltea.
4. **Claude** (API de Anthropic) arma la matriz en un formato fijo. Si un dato
   no aparece en las páginas, escribe "no encontrado": un dato inventado es
   peor que uno faltante.
5. La app **verifica cada dato**: busca en la página indicada la frase que lo
   respalda y le pone una etiqueta.

   | Etiqueta | Significado |
   |---|---|
   | Verificado | La cita aparece textual en la página de origen. |
   | Revisar | La página existe, pero la cita no aparece textual. |
   | Fuente no verificada | La URL indicada no es ninguna de las páginas leídas. |
   | No encontrado | El dato no aparece en las páginas leídas. |

6. Después de los precios va la **recomendación de compra o contratación**
   (hasta 400 caracteres), basada solo en los datos de la matriz. El criterio
   por defecto es "mejor relación calidad-precio"; el usuario puede indicar
   otro en el formulario.
7. El informe termina con **"Supuestos y aclaraciones"**: lo que condiciona la
   comparación (zona, promociones, datos faltantes, páginas que no se pudieron
   leer, uso de la caché, criterio usado). Se puede descargar en JSON.
8. Cada informe **se guarda solo** al terminar y la app abre su página propia
   (`/informes/<id>`). Volver a verlo no llama a Firecrawl ni a Claude, así que
   no gasta créditos. Los informes no se borran desde la app.

Mientras corre (1 a 3 minutos), la pantalla muestra el avance en vivo.

## Tecnología

- [Next.js](https://nextjs.org) 16 + TypeScript (pantalla y servidor en un solo proyecto)
- [MUI](https://mui.com) para la estética Material Design
- [Firecrawl](https://firecrawl.dev) para leer los sitios
- [API de Anthropic](https://docs.anthropic.com) (Claude) para armar la matriz
- Postgres en [Neon](https://neon.tech) para la caché y los informes guardados
- Despliegue en [Vercel](https://vercel.com)

### Archivos principales

| Archivo | Qué hace |
|---|---|
| `src/app/api/analizar/route.ts` | Corre el análisis y envía el avance en vivo |
| `src/lib/analisis.ts` | Coordina todo y verifica cada dato |
| `src/lib/firecrawl.ts` | Lee los sitios (siempre pasando por la caché) |
| `src/lib/seleccion-paginas.ts` | Elige qué páginas de cada sitio leer |
| `src/lib/claude.ts` | Instrucciones y llamada a Claude |
| `src/lib/esquema.ts` | Formato de la matriz y del informe |
| `src/lib/cache.ts` | **Único** módulo que toca la caché (se puede cambiar el almacenamiento sin tocar el resto) |
| `src/lib/informes.ts` | **Único** módulo que guarda y lee los informes guardados |
| `src/lib/usuarios.ts`, `src/lib/sesion.ts` | Usuarios, ingreso y cookie de sesión |
| `src/lib/cupo.ts` | Límite de informes del usuario de demostración |
| `src/app/page.tsx` | Inicio: nuevo informe o informes guardados |
| `src/app/nuevo/`, `src/app/informes/` | Formulario, lista de informes e informe guardado |
| `src/components/ResultadoInforme.tsx` | Pantalla del informe |

## Credenciales y seguridad

- Todas las claves viven en variables de entorno. En el repositorio solo está
  `.env.example`, con los nombres y sin valores.
- Las llamadas a Firecrawl, Anthropic y la base se hacen desde el servidor:
  ninguna clave llega al navegador.
- La app pide usuario y contraseña para que nadie con el link gaste créditos.
  Hay dos usuarios: `admin` (sin límite) y `pruebas`, de demostración, que
  puede crear hasta 3 informes (`DEMO_MAX_INFORMES`); la pantalla se lo indica
  con una leyenda. Todos ven todos los informes guardados, con su autor.
- Las contraseñas viven solo en variables de entorno. La cookie de sesión lleva
  el usuario firmado con `AUTH_SECRET`, así que no se puede cambiar a mano.

### Variables de entorno

| Variable | Para qué |
|---|---|
| `FIRECRAWL_API_KEY` | Leer los sitios |
| `ANTHROPIC_API_KEY` | Usar Claude |
| `DATABASE_URL` | Conexión a Postgres (caché e informes guardados) |
| `APP_PASSWORD` | Contraseña del usuario `admin` |
| `DEMO_PASSWORD` | Contraseña del usuario `pruebas` (vacía = desactivado) |
| `DEMO_MAX_INFORMES` | Máximo de informes del usuario `pruebas` (por defecto 3) |
| `AUTH_SECRET` | Secreto aleatorio de 32 caracteres o más para firmar la sesión |
| `CLAUDE_MODEL` | Modelo de Claude (por defecto `claude-sonnet-5-5`) |
| `CACHE_TTL_HOURS` | Horas de vigencia de la caché (por defecto 24) |

## Correr en tu compu

Requisitos: Node.js 20 o superior y cuentas en Firecrawl, Anthropic y Neon.

```bash
npm install
cp .env.example .env      # y completá los valores en .env
npm run dev               # abre http://localhost:3000
```

Para generar un `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Las tablas de la caché y de los informes se crean solas la primera vez.

### Scripts de prueba

```bash
npm run probar:cache                                   # caché contra la base (no gasta créditos)
npm run probar:informes                                # informes guardados contra la base (no gasta créditos)
npm run probar:firecrawl -- <url> "<rubro>"            # lectura de un sitio (gasta créditos)
npm run probar:analisis -- scripts/ejemplos/caso-prueba-internet-hogar.json   # análisis completo
```

## Desplegar en Vercel

1. Importar el repositorio en Vercel (Add New → Project).
2. Cargar las variables de entorno en Settings → Environment Variables. Usar un
   `AUTH_SECRET` y una `APP_PASSWORD` propios de producción, y una
   `DEMO_PASSWORD` inventada solo para la demo.
3. Desplegar. La ruta del análisis tiene un tiempo máximo de 300 s (`maxDuration`).

## Limitaciones conocidas

- Lee lo que cada sitio publica. No verifica cobertura, disponibilidad ni
  condiciones particulares; eso se declara en "Supuestos y aclaraciones".
- Lee hasta 5 páginas por competidor, elegidas por palabras clave. Si la
  información está en otra página, puede figurar como "no encontrado".
- Los sitios que se arman solo con JavaScript o que bloquean lectores
  automáticos pueden leerse parcialmente.

## Versiones

- La V1 quedó marcada con el tag `v1.0`. La V2 suma informes guardados,
  pantalla de inicio y recomendación de compra.
- **Extra:** conexión con el caso "Voz del cliente".
