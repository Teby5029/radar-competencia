// Usuarios de la app.
//
// Los NOMBRES de usuario están acá; las CONTRASEÑAS no: cada una vive solo en
// su variable de entorno (.env en tu compu, panel de Vercel en producción).
// - admin: usuario principal, sin límite de informes.
// - pruebas: usuario de demostración, con un máximo de informes
//   (DEMO_MAX_INFORMES, 3 por defecto). Si DEMO_PASSWORD está vacía, queda
//   desactivado.

export type NombreUsuario = "admin" | "pruebas";

type DefinicionUsuario = {
  /** Variable de entorno con la contraseña. */
  variableContrasena: string;
  /** Máximo de informes que puede crear, o null si no tiene límite. */
  limite: () => number | null;
};

const LIMITE_DEMO_POR_DEFECTO = 3;

const USUARIOS: Record<NombreUsuario, DefinicionUsuario> = {
  admin: { variableContrasena: "APP_PASSWORD", limite: () => null },
  pruebas: {
    variableContrasena: "DEMO_PASSWORD",
    limite: () => {
      const valor = Number(process.env.DEMO_MAX_INFORMES);
      return Number.isInteger(valor) && valor >= 0 ? valor : LIMITE_DEMO_POR_DEFECTO;
    },
  },
};

/** Indica si un texto es el nombre de un usuario existente. */
export function esUsuario(nombre: string): nombre is NombreUsuario {
  return Object.hasOwn(USUARIOS, nombre);
}

/** Contraseña configurada para el usuario, o null si no tiene (usuario desactivado). */
export function contrasenaDe(usuario: NombreUsuario): string | null {
  return process.env[USUARIOS[usuario].variableContrasena] || null;
}

/** Máximo de informes que puede crear el usuario, o null si no tiene límite. */
export function limiteDeInformes(usuario: NombreUsuario): number | null {
  return USUARIOS[usuario].limite();
}
