// Pantalla del formulario para un informe nuevo.
//
// El formulario necesita saber quién está conectado (para la leyenda y el
// límite del usuario de demostración). Eso se averigua al recibir cada pedido,
// así que va dentro de <Suspense>.
import { Suspense } from "react";
import Container from "@mui/material/Container";
import { BotonInicio } from "@/components/BotonEnlace";
import FormularioAnalisis from "@/components/FormularioAnalisis";
import LeyendaDemo from "@/components/LeyendaDemo";
import { cupoDe, usuarioActual } from "@/lib/cupo";

export const metadata = { title: "Nuevo informe · Radar de competencia" };

async function FormularioConCupo() {
  const usuario = await usuarioActual();
  const cupo = usuario ? await cupoDe(usuario).catch(() => null) : null;
  return (
    <>
      <LeyendaDemo cupo={cupo} />
      <FormularioAnalisis bloqueado={cupo !== null && cupo.restantes <= 0} />
    </>
  );
}

export default function PaginaNuevo() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, sm: 6 } }}>
      <BotonInicio />
      <Suspense fallback={<FormularioAnalisis bloqueado />}>
        <FormularioConCupo />
      </Suspense>
    </Container>
  );
}
