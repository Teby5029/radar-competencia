"use client";

// Botón que lleva a otra pantalla de la app (sin recargar la página entera).
// Es un componente "de navegador" porque el botón de Material UI necesita
// recibir el Link de Next.js, y eso solo se puede hacer de este lado.
import NextLink from "next/link";
import Button, { type ButtonProps } from "@mui/material/Button";

type Props = Pick<ButtonProps, "variant" | "size" | "children" | "sx"> & { href: string };

export default function BotonEnlace({ href, ...resto }: Props) {
  return <Button component={NextLink} href={href} {...resto} />;
}

/** "← Volver al inicio": va en el formulario, la lista y cada informe. */
export function BotonInicio() {
  return (
    <BotonEnlace href="/" sx={{ mb: 2, ml: -1 }}>
      ← Volver al inicio
    </BotonEnlace>
  );
}
