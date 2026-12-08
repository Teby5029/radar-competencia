// Lista de informes guardados.
//
// La lista se lee de la base en cada visita. connection() le indica a Next.js
// que no la arme de antemano al compilar, y <Suspense> muestra un aviso de
// carga mientras llega.
import { Suspense } from "react";
import { connection } from "next/server";
import Alert from "@mui/material/Alert";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { BotonInicio } from "@/components/BotonEnlace";
import ListaInformes from "@/components/ListaInformes";
import { listarInformes } from "@/lib/informes";

export const metadata = { title: "Informes guardados · Radar de competencia" };

async function Lista() {
  await connection();
  const resultado = await listarInformes().then(
    (informes) => ({ informes, error: null }),
    (error: unknown) => ({
      informes: [],
      error: error instanceof Error ? error.message : "No se pudo leer la lista de informes.",
    }),
  );

  if (resultado.error) return <Alert severity="error">{resultado.error}</Alert>;
  return <ListaInformes informes={resultado.informes} />;
}

export default function PaginaInformes() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, sm: 6 } }}>
      <BotonInicio />
      <Typography variant="h4" component="h1" gutterBottom>
        Informes guardados
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Del más nuevo al más viejo. Cada informe se muestra tal como se generó.
      </Typography>
      <Suspense fallback={<Typography color="text.secondary">Cargando informes…</Typography>}>
        <Lista />
      </Suspense>
    </Container>
  );
}
