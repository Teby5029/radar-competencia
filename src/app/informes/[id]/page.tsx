// Un informe guardado. Se lee de la base: no llama a Firecrawl ni a Claude.
import { Suspense } from "react";
import { connection } from "next/server";
import Alert from "@mui/material/Alert";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import BotonEnlace, { BotonInicio } from "@/components/BotonEnlace";
import ResultadoInforme from "@/components/ResultadoInforme";
import { obtenerInforme } from "@/lib/informes";

export const metadata = { title: "Informe · Radar de competencia" };

async function VistaInforme({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const resultado = await obtenerInforme(id).then(
    (guardado) => ({ guardado, error: null }),
    (error: unknown) => ({
      guardado: null,
      error: error instanceof Error ? error.message : "No se pudo leer el informe.",
    }),
  );

  if (resultado.error) return <Alert severity="error">{resultado.error}</Alert>;
  if (!resultado.guardado) {
    return (
      <Alert severity="warning">
        No se encontró este informe. Puede que el link esté incompleto.
      </Alert>
    );
  }
  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Creado por: {resultado.guardado.creadoPor ?? "sin dato"}
      </Typography>
      <ResultadoInforme informe={resultado.guardado.informe} />
    </>
  );
}

export default function PaginaInforme({ params }: PageProps<"/informes/[id]">) {
  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 6 } }}>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
        <BotonInicio />
        <BotonEnlace href="/informes" sx={{ mb: 2 }}>
          Ver todos los informes
        </BotonEnlace>
      </Stack>
      <Suspense fallback={<Typography color="text.secondary">Cargando informe…</Typography>}>
        <VistaInforme params={params} />
      </Suspense>
    </Container>
  );
}
