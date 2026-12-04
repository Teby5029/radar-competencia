// Pantalla de ingreso con contraseña compartida.
import Container from "@mui/material/Container";
import FormularioLogin from "@/components/FormularioLogin";

export const metadata = { title: "Ingresar · Radar de competencia" };

export default function PaginaLogin() {
  return (
    <Container maxWidth="xs" sx={{ py: { xs: 6, sm: 10 } }}>
      <FormularioLogin />
    </Container>
  );
}
