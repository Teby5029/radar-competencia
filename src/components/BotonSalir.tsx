"use client";

// Botón "Salir" de la barra superior. No se muestra en la pantalla de login.
import { usePathname, useRouter } from "next/navigation";
import Button from "@mui/material/Button";

export default function BotonSalir() {
  const ruta = usePathname();
  const router = useRouter();
  if (ruta === "/login") return null;

  async function salir() {
    await fetch("/api/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
    router.refresh(); // descarta las pantallas guardadas de la sesión anterior
  }

  return (
    <Button color="secondary" onClick={salir}>
      Salir
    </Button>
  );
}
