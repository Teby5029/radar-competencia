// Pantalla principal. Por ahora solo muestra la bienvenida;
// en el paso 3 acá va el formulario del análisis.
import Container from "@mui/material/Container";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";

export default function Home() {
  return (
    <Container maxWidth="md" sx={{ py: 6 }}>
      <Card>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h4" component="h1" gutterBottom>
            Radar de competencia
          </Typography>
          <Typography color="text.secondary">
            Cargá un producto o rubro y entre 2 y 4 competidores. La app lee sus
            sitios y arma una matriz comparativa de propuesta de valor,
            funcionalidades y precios, con la fuente de cada dato.
          </Typography>
        </CardContent>
      </Card>
    </Container>
  );
}
