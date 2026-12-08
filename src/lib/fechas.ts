// Formato de fechas de la interfaz.
//
// Los informes guardados se dibujan primero en el servidor (que en Vercel usa
// la hora UTC) y después en el navegador. Para que ambos muestren la misma
// fecha y hora, se usa siempre la misma zona horaria, sin depender del reloj
// de cada uno.
const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

/** Fecha en formato AAAA-MM-DD. */
export const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("sv-SE", { timeZone: ZONA_HORARIA });

/** Fecha y hora legibles, por ejemplo "8 dic 2026, 18:30". */
export const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: ZONA_HORARIA,
  });
