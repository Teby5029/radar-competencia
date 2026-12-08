// Pantalla del formulario para un informe nuevo.
import Container from "@mui/material/Container";
import { BotonInicio } from "@/components/BotonEnlace";
import FormularioAnalisis from "@/components/FormularioAnalisis";

export const metadata = { title: "Nuevo informe · Radar de competencia" };

export default function PaginaNuevo() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, sm: 6 } }}>
      <BotonInicio />
      <FormularioAnalisis />
    </Container>
  );
}
