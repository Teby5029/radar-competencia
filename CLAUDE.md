# Radar de competencia

## Contexto
Estoy construyendo esta app como parte de un curso. Soy principiante en
programación: explicá cada decisión técnica en lenguaje simple.
La app investiga a los competidores de un producto o servicio y arma una matriz
comparativa donde cada dato indica la fuente de la que salió.
La interfaz y los informes están en español.

## Objetivo y alcance de la V1
La V1 debe cumplir todo lo siguiente:
1. Una app web donde el usuario carga el producto o rubro a analizar y entre 2 y
   4 competidores, cada uno con su nombre y la URL de su sitio. La app valida
   ese mínimo y ese máximo.
2. Firecrawl lee las páginas públicas de cada competidor y devuelve markdown.
3. Una caché de lo que trae Firecrawl, para no gastar créditos cada vez que se
   recarga la página o se repite un análisis.
4. Claude (API de Anthropic) arma la matriz comparativa con tres dimensiones:
   propuesta de valor, funcionalidades y precios. Cada dato lleva el link de la
   página de donde salió.
5. El resultado incluye una sección "Supuestos y aclaraciones".
6. La app queda desplegada y accesible por un link, con el código en GitHub y
   sin credenciales adentro (ver "Despliegue" y "Seguridad").

Fuera de la V1: informes guardados (V2) y la conexión con el caso "Voz del
cliente" (extra). Ver "Versiones y extras".

## Alcance de la V2
La V1 quedó marcada con el tag `v1.0`. La V2 se trabaja en `main`; cada push
redespliega producción, así que solo se sube lo que ya está probado.
1. Informes guardados: cada análisis terminado se guarda solo y se puede volver
   a abrir cuando se quiera, sin llamar de nuevo a Firecrawl ni a Claude. Se
   pueden ver y descargar, no borrar. El código del guardado va aislado en un
   solo módulo, como la caché.
2. Pantalla de inicio con dos opciones: "Nuevo informe" e "Informes guardados".
   Desde el formulario, la lista y cada informe se puede volver al inicio. Al
   terminar un análisis, la app lleva a la página del informe guardado.
3. Recomendación de compra o contratación, después de la sección de precios y
   de 400 caracteres como máximo. El criterio por defecto es "mejor relación
   calidad-precio"; el usuario puede cambiarlo en un campo opcional propio del
   formulario. Sigue las reglas de los datos: se basa solo en lo que está en la
   matriz y, si faltan datos para recomendar, lo dice en lugar de inventar.
4. Usuarios: se entra con usuario y contraseña. "admin" no tiene límite;
   "pruebas" es un usuario de demostración que puede crear hasta 3 informes
   (configurable con DEMO_MAX_INFORMES) y la pantalla lo indica con una leyenda.
   El límite se controla en el servidor. Todos los usuarios ven todos los
   informes, con su autor. Las contraseñas solo en variables de entorno
   (APP_PASSWORD, DEMO_PASSWORD).
Los cambios en la base de datos son aditivos (tablas nuevas, sin tocar las que
ya usa producción).

## Diseño independiente del rubro
La app sirve para cualquier producto o rubro. Nada del código, de los textos ni
de las instrucciones al modelo puede depender de una empresa o un producto
concreto. Las particularidades de cada rubro se manejan con dos mecanismos:
- Un campo opcional de contexto de comparación (zona, segmento, tipo de cliente,
  etc.).
- La sección "Supuestos y aclaraciones" de cada informe.
Si falta un dato de contexto necesario para comparar de forma pareja, el
informe lo advierte en esa sección.

## Reglas de los datos
El informe sirve para tomar decisiones, así que un dato inventado es peor que un
dato faltante.
- No inventes. Si un dato no aparece en las páginas leídas, escribí
  "no encontrado". Es especialmente importante con los precios.
- Cada dato incluye: valor, URL de origen y fecha de lectura de la página.
- Precios: separá el precio promocional del regular y registrá vigencia,
  condiciones, moneda e impuestos cuando consten.
- Todo lo que condicione la comparación (zona, tipo de cliente, promociones,
  datos faltantes, páginas que no se pudieron leer) va en "Supuestos y
  aclaraciones".

Ejemplo de dato bien registrado:
- Competidor: X | Dato: precio regular del plan Y | Valor: $12.345 por mes |
  Fuente: https://... | Leído: 2026-12-04

Ejemplo de dato faltante:
- Competidor: X | Dato: precio regular del plan Y | Valor: no encontrado |
  Fuente: https://... (página leída, sin precio visible)

## Caché de Firecrawl
- Clave: la URL. Se guarda el markdown junto con la fecha de lectura.
- Si la copia es reciente, se reutiliza sin llamar a Firecrawl. Proponé en el
  plan el criterio de "reciente".
- Debe existir una opción para forzar una lectura nueva.
- El código de la caché va aislado en un solo módulo, para poder reemplazar el
  mecanismo de almacenamiento sin tocar el resto.

## Caso de prueba (no es parte del diseño)
Internet para el hogar: Movistar, Claro y Personal (Telecom, que incluye los
combos con Flow). Referencia: CABA, dirección neutra "Av. Corrientes 1000, CABA".
Los sitios pueden mostrar precios promocionales y condicionar los planes a la
cobertura de la dirección. La V1 lee lo que cada sitio publica y declara la zona
como supuesto, sin verificarla contra la cobertura real.

## Despliegue
- El enunciado del curso pide desplegar en EasyPanel (VPS) con dominio propio.
  Vercel es una alternativa que todavía no está confirmada por el curso.
- No decidas el despliegue. Elegí un stack y una arquitectura que funcionen en
  ambas opciones y señalá en el plan qué cambiaría en cada una (por ejemplo, dónde
  se guarda la caché).
- Las variables de entorno se cargan en el panel del servicio de despliegue.

## Seguridad: credenciales
Aplica a TODA credencial, no solo a las que se nombran: claves de API
(FIRECRAWL_API_KEY, ANTHROPIC_API_KEY y cualquier otra que aparezca después),
tokens, contraseñas, cadenas de conexión a bases de datos, usuarios de prueba y
cualquier otro secreto.
- Viven solo en variables de entorno; en local, en un archivo .env.
- .env está en .gitignore antes del primer commit. Se versiona un .env.example
  con los nombres de las variables y sin valores.
- Nunca escribas una credencial en el código, en commits, README, logs,
  mensajes de error, capturas ni ejemplos.
- Las llamadas a servicios externos se hacen desde el servidor. Ninguna
  credencial llega al navegador.
- Antes de cada commit, revisá que los cambios no contengan credenciales.
- Si una credencial llegó a entrar en un commit, considerala comprometida:
  avisame para revocarla y generar otra. Borrarla del código no alcanza, porque
  queda en el historial.

## Carpeta docs/: nunca va al repo
- Todo lo que está en `docs/` (memorias, entregas, notas, PDFs, cualquier
  archivo y subcarpeta) es solo local, igual que `.env`.
- `docs/` está en .gitignore. No lo saques de ahí, no uses `git add -f` sobre
  esa carpeta y no copies su contenido a otras partes del repo.
- Antes de cada commit, revisá que no se cuele ningún archivo de `docs/`.
- Si un archivo de `docs/` llegó a un commit, avisame: borrarlo después no
  alcanza, porque queda en el historial.

## Forma de trabajo
- Empezá en modo plan: leé este archivo completo, proponé un plan por pasos y
  esperá mi aprobación antes de escribir código.
- Si algo de este archivo es ambiguo o se contradice, preguntame antes de asumir.
- Trabajá en pasos chicos, probá cada uno y hacé un commit por paso con un
  mensaje claro.
- No instales dependencias ni ejecutes comandos de riesgo sin explicármelos antes.
- Al terminar cada paso, decime qué hiciste y cómo verificarlo.

## Entregables y criterio de terminado
- Link a la app funcionando (y demo o video, si el formulario del curso lo pide).
  Si la app pide login, un usuario de prueba creado solo para esto, nunca una
  contraseña real.
- Repositorio de GitHub sin credenciales.
La V1 está terminada cuando se puede cargar un análisis de 2 a 4 competidores,
se obtiene la matriz con fuente en cada dato y la sección de supuestos, y la app
está desplegada.

## Versiones y extras
- V2 (en curso): ver "Alcance de la V2".
- Extra del curso (posterior): mostrar también el reporte del caso "Voz del
  cliente", con ambos casos conectados. Detalles pendientes.
