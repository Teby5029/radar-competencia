"use client";

// Formulario de contraseña. Si es correcta, vuelve a la pantalla que se
// quería abrir (o al inicio).
import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { rutaInternaSegura } from "@/lib/rutas";

export default function FormularioLogin() {
  const router = useRouter();
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function ingresar(evento: SyntheticEvent) {
    evento.preventDefault();
    if (!contrasena) {
      setError("Escribí la contraseña.");
      return;
    }
    setError(null);
    setEnviando(true);
    try {
      const respuesta = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contrasena }),
      });
      if (!respuesta.ok) {
        const cuerpo = await respuesta.json().catch(() => ({}));
        setError(cuerpo.mensaje ?? "No se pudo ingresar.");
        setContrasena("");
        return;
      }
      const siguiente = new URLSearchParams(window.location.search).get("siguiente");
      router.replace(rutaInternaSegura(siguiente));
      router.refresh(); // descarta lo que el navegador tenía guardado de antes del login
    } catch {
      setError("No se pudo conectar con el servidor. Probá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Card component="form" onSubmit={ingresar} noValidate>
      <CardContent sx={{ p: 4 }}>
        <Typography variant="h5" component="h1" gutterBottom>
          Ingresar
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Esta app usa créditos pagos. Escribí la contraseña de acceso para continuar.
        </Typography>
        <Stack spacing={2.5}>
          <TextField
            label="Contraseña"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            fullWidth
          />
          {error && <Alert severity="error">{error}</Alert>}
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={enviando}
            startIcon={enviando ? <CircularProgress size={18} color="inherit" /> : undefined}
          >
            {enviando ? "Verificando…" : "Ingresar"}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
