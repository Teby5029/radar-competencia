// Pantalla de inicio: empezar un informe nuevo o ver los guardados.
import { Suspense } from "react";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import BotonEnlace from "@/components/BotonEnlace";
import LeyendaDemo from "@/components/LeyendaDemo";
import { cupoDe, usuarioActual } from "@/lib/cupo";

const opciones = [
  {
    titulo: "Nuevo informe",
    texto:
      "Cargá el producto o rubro y entre 2 y 4 competidores. La app lee sus sitios y arma la matriz con una recomendación de compra.",
    href: "/nuevo",
    boton: "Empezar",
    variante: "contained" as const,
  },
  {
    titulo: "Informes guardados",
    texto:
      "Volvé a ver los análisis anteriores tal como se generaron, sin volver a leer los sitios ni gastar créditos.",
    href: "/informes",
    boton: "Ver informes",
    variante: "outlined" as const,
  },
];

/** Leyenda del usuario de demostración (se averigua al recibir el pedido). */
async function Leyenda() {
  const usuario = await usuarioActual();
  const cupo = usuario ? await cupoDe(usuario).catch(() => null) : null;
  return <LeyendaDemo cupo={cupo} />;
}

export default function Inicio() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, sm: 6 } }}>
      <Typography variant="h4" component="h1" gutterBottom>
        Radar de competencia
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>
        La app lee los sitios de los competidores y arma una matriz comparativa de
        propuesta de valor, funcionalidades y precios, con la fuente de cada dato.
      </Typography>
      <Suspense fallback={null}>
        <Leyenda />
      </Suspense>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={3}>
        {opciones.map((o) => (
          <Card key={o.href} sx={{ flex: 1, display: "flex" }}>
            <CardContent
              sx={{ p: { xs: 2, sm: 3 }, display: "flex", flexDirection: "column", gap: 2 }}
            >
              <Typography variant="h5" component="h2">
                {o.titulo}
              </Typography>
              <Typography color="text.secondary" sx={{ flexGrow: 1 }}>
                {o.texto}
              </Typography>
              <BotonEnlace href={o.href} variant={o.variante} size="large">
                {o.boton}
              </BotonEnlace>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </Container>
  );
}
