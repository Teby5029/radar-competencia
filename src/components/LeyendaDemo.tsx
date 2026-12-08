// Leyenda para el usuario de demostración: cuántos informes puede crear y
// cuántos le quedan. A los usuarios sin límite (cupo null) no les muestra nada.
import Alert from "@mui/material/Alert";
import type { Cupo } from "@/lib/cupo";

export default function LeyendaDemo({ cupo }: { cupo: Cupo | null }) {
  if (!cupo) return null;
  const { limite, restantes } = cupo;
  return (
    <Alert severity={restantes > 0 ? "info" : "warning"} sx={{ mb: 3 }}>
      <strong>Usuario de demostración:</strong> podés crear hasta {limite}{" "}
      {limite === 1 ? "informe" : "informes"}.{" "}
      {restantes > 0
        ? `Te ${restantes === 1 ? "queda" : "quedan"} ${restantes}.`
        : "Ya usaste todos; podés seguir viendo los informes guardados."}
    </Alert>
  );
}
