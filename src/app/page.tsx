// Pantalla principal: presentación breve y formulario del análisis.
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import FormularioAnalisis from "@/components/FormularioAnalisis";

export default function Home() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, sm: 6 } }}>
      <Typography variant="h4" component="h1" gutterBottom>
        Radar de competencia
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>
        La app lee los sitios de los competidores y arma una matriz comparativa de
        propuesta de valor, funcionalidades y precios, con la fuente de cada dato.
      </Typography>
      <FormularioAnalisis />
    </Container>
  );
}
