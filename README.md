# Radar de competencia

App web que investiga a los competidores de un producto o servicio y arma una
**matriz comparativa** (propuesta de valor, funcionalidades y precios) en la que
**cada dato indica la página de la que salió** y la fecha en que se leyó.

Proyecto del curso de AI Product Manager. Sirve para cualquier rubro: nada del
código ni de las instrucciones al modelo depende de una empresa concreta.

## Cómo funciona

1. El usuario carga el producto o rubro, un contexto de comparación opcional
   (zona, segmento, tipo de cliente…) y entre 2 y 4 competidores con la URL de
   su sitio.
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

6. El informe termina con **"Supuestos y aclaraciones"**: lo que condiciona la
   comparación (zona, promociones, datos faltantes, páginas que no se pudieron
   leer, uso de la caché). Se puede descargar en JSON.

Mientras corre (1 a 3 minutos), la pantalla muestra el avance en vivo.

## Tecnología

- [Next.js](https://nextjs.org) 16 + TypeScript (pantalla y servidor en un solo proyecto)
- [MUI](https://mui.com) para la estética Material Design
- [Firecrawl](https://firecrawl.dev) para leer los sitios
- [API de Anthropic](https://docs.anthropic.com) (Claude) para armar la matriz
- Postgres en [Neon](https://neon.tech) para la caché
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
| `src/components/ResultadoInforme.tsx` | Pantalla del informe |

## Credenciales y seguridad

- Todas las claves viven en variables de entorno. En el repositorio solo está
  `.env.example`, con los nombres y sin valores.
- Las llamadas a Firecrawl, Anthropic y la base se hacen desde el servidor:
  ninguna clave llega al navegador.
- La app pide una contraseña compartida para que nadie con el link gaste créditos.

### Variables de entorno

| Variable | Para qué |
|---|---|
| `FIRECRAWL_API_KEY` | Leer los sitios |
| `ANTHROPIC_API_KEY` | Usar Claude |
| `DATABASE_URL` | Conexión a Postgres (la caché) |
| `APP_PASSWORD` | Contraseña para entrar a la app |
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

La tabla de la caché se crea sola la primera vez.

### Scripts de prueba

```bash
npm run probar:cache                                   # caché contra la base (no gasta créditos)
npm run probar:firecrawl -- <url> "<rubro>"            # lectura de un sitio (gasta créditos)
npm run probar:analisis -- scripts/ejemplos/caso-prueba-internet-hogar.json   # análisis completo
```

## Desplegar en Vercel

1. Importar el repositorio en Vercel (Add New → Project).
2. Cargar las variables de entorno en Settings → Environment Variables. Usar un
   `AUTH_SECRET` y una `APP_PASSWORD` propios de producción.
3. Desplegar. La ruta del análisis tiene un tiempo máximo de 300 s (`maxDuration`).

## Limitaciones conocidas (V1)

- Lee lo que cada sitio publica. No verifica cobertura, disponibilidad ni
  condiciones particulares; eso se declara en "Supuestos y aclaraciones".
- Lee hasta 5 páginas por competidor, elegidas por palabras clave. Si la
  información está en otra página, puede figurar como "no encontrado".
- Los sitios que se arman solo con JavaScript o que bloquean lectores
  automáticos pueden leerse parcialmente.

## Próximas versiones

- **V2: informes guardados.** La base y el formato del informe ya están listos
  para guardarlos tal cual.
- **Extra:** conexión con el caso "Voz del cliente".
