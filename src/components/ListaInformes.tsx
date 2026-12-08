"use client";

// Lista de informes guardados: fecha, rubro y competidores de cada uno, con
// link a su página.
import NextLink from "next/link";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import BotonEnlace from "@/components/BotonEnlace";
import { fechaYHora } from "@/lib/fechas";
import type { ResumenInforme } from "@/lib/informes";

export default function ListaInformes({ informes }: { informes: ResumenInforme[] }) {
  if (informes.length === 0) {
    return (
      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Typography sx={{ mb: 2 }}>Todavía no hay informes guardados.</Typography>
          <BotonEnlace href="/nuevo" variant="contained">
            Crear el primero
          </BotonEnlace>
        </CardContent>
      </Card>
    );
  }

  return (
    <Stack spacing={1.5}>
      {informes.map((r) => (
        <Card key={r.id}>
          <CardActionArea component={NextLink} href={`/informes/${r.id}`}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 500 }}>
                {r.rubro}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {r.competidores.join(" · ")}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {fechaYHora(r.creadoEn)} · Creado por: {r.creadoPor ?? "sin dato"}
              </Typography>
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Stack>
  );
}
