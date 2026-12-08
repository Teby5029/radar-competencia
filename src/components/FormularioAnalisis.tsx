"use client";

// Formulario para cargar un análisis: rubro, contexto opcional, de 2 a 4
// competidores y la opción de forzar una lectura nueva de los sitios.
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ResultadoInforme from "@/components/ResultadoInforme";
import type { Informe, MensajeAnalisis } from "@/lib/esquema";
import {
  CRITERIO_POR_DEFECTO,
  MAX_COMPETIDORES,
  MIN_COMPETIDORES,
  analisisSchema,
  erroresPorCampo,
} from "@/lib/validacion";

type FilaCompetidor = { id: number; nombre: string; url: string };
type Aviso = { tipo: "success" | "error"; texto: string } | null;

/**
 * Lee la respuesta en vivo del servidor: una línea JSON por mensaje.
 * Llama a `alRecibir` con cada mensaje apenas llega.
 */
async function leerMensajes(
  cuerpo: ReadableStream<Uint8Array>,
  alRecibir: (m: MensajeAnalisis) => void,
) {
  const lector = cuerpo.getReader();
  const decodificador = new TextDecoder();
  let pendiente = "";
  for (;;) {
    const { value, done } = await lector.read();
    if (done) break;
    pendiente += decodificador.decode(value, { stream: true });
    const lineas = pendiente.split("\n");
    pendiente = lineas.pop() ?? ""; // la última puede estar incompleta
    for (const linea of lineas)
      if (linea.trim()) alRecibir(JSON.parse(linea) as MensajeAnalisis);
  }
  if (pendiente.trim()) alRecibir(JSON.parse(pendiente) as MensajeAnalisis);
}

export default function FormularioAnalisis({
  bloqueado = false,
}: {
  /** El usuario de demostración ya usó todos sus informes. */
  bloqueado?: boolean;
}) {
  const router = useRouter();
  // Cada fila tiene un id propio para que React no las confunda al quitar una.
  const proximoId = useRef(MIN_COMPETIDORES + 1);
  const [rubro, setRubro] = useState("");
  const [contexto, setContexto] = useState("");
  const [criterio, setCriterio] = useState("");
  const [competidores, setCompetidores] = useState<FilaCompetidor[]>([
    { id: 1, nombre: "", url: "" },
    { id: 2, nombre: "", url: "" },
  ]);
  const [forzarLectura, setForzarLectura] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [avances, setAvances] = useState<string[]>([]);
  const [segundos, setSegundos] = useState(0);
  const [informe, setInforme] = useState<Informe | null>(null);
  const resultadoRef = useRef<HTMLDivElement>(null);

  // Contador de segundos mientras corre el análisis.
  useEffect(() => {
    if (!enviando) return;
    const inicio = Date.now();
    const id = setInterval(
      () => setSegundos(Math.round((Date.now() - inicio) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, [enviando]);

  // Cuando llega el informe, se baja hasta él.
  useEffect(() => {
    if (informe)
      resultadoRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }, [informe]);

  // Al editar un campo, se borra su mensaje de error.
  function limpiarError(clave: string) {
    if (errores[clave] || errores.competidores) {
      const resto = { ...errores };
      delete resto[clave];
      delete resto.competidores;
      setErrores(resto);
    }
  }

  function cambiarCompetidor(
    indice: number,
    campo: "nombre" | "url",
    valor: string,
  ) {
    setCompetidores((filas) =>
      filas.map((f, i) => (i === indice ? { ...f, [campo]: valor } : f)),
    );
    limpiarError(`competidores.${indice}.${campo}`);
  }

  function agregarCompetidor() {
    if (competidores.length >= MAX_COMPETIDORES) return;
    setCompetidores((filas) => [
      ...filas,
      { id: proximoId.current++, nombre: "", url: "" },
    ]);
    setErrores({});
  }

  function quitarCompetidor(indice: number) {
    if (competidores.length <= MIN_COMPETIDORES) return;
    setCompetidores((filas) => filas.filter((_, i) => i !== indice));
    setErrores({}); // los índices cambian, así que se vuelven a calcular al enviar
  }

  async function enviar(evento: SyntheticEvent) {
    evento.preventDefault();
    setAviso(null);

    const datos = {
      rubro,
      contexto,
      criterio,
      competidores: competidores.map(({ nombre, url }) => ({ nombre, url })),
      forzarLectura,
    };

    // 1) Validación en el navegador: avisa al instante, sin ir al servidor.
    const local = analisisSchema.safeParse(datos);
    if (!local.success) {
      setErrores(erroresPorCampo(local.error));
      setAviso({ tipo: "error", texto: "Revisá los datos marcados." });
      return;
    }
    setErrores({});

    // 2) Envío al servidor, que vuelve a validar y responde en vivo.
    setInforme(null);
    setAvances([]);
    setSegundos(0);
    setEnviando(true);
    try {
      const respuesta = await fetch("/api/analizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datos),
      });
      if (respuesta.status === 401) {
        router.replace("/login"); // la sesión venció
        return;
      }
      if (!respuesta.ok || !respuesta.body) {
        const cuerpo = await respuesta.json().catch(() => ({}));
        setErrores(cuerpo.errores ?? {});
        setAviso({
          tipo: "error",
          texto: cuerpo.mensaje ?? "No se pudo procesar el pedido.",
        });
        return;
      }

      let terminado = false;
      const guardado: { id: string | null } = { id: null };
      await leerMensajes(respuesta.body, (m) => {
        if (m.tipo === "avance") setAvances((lista) => [...lista, m.mensaje]);
        else if (m.tipo === "resultado") {
          terminado = true;
          if (m.id) {
            // Quedó guardado: se pasa a su página propia.
            setAvances((lista) => [...lista, "Abriendo el informe guardado…"]);
            guardado.id = m.id;
          } else {
            // No se pudo guardar: se muestra acá abajo, como en la V1.
            setInforme(m.informe);
            setAviso({
              tipo: "error",
              texto: `Análisis terminado. ${m.avisoGuardado ?? "El informe no se pudo guardar."}`,
            });
          }
        } else if (m.tipo === "error") {
          terminado = true;
          setAviso({
            tipo: "error",
            texto: `No se pudo completar el análisis: ${m.mensaje}`,
          });
        }
      });
      if (guardado.id) {
        router.push(`/informes/${guardado.id}`);
        return;
      }
      if (!terminado) {
        setAviso({
          tipo: "error",
          texto:
            "La conexión se cortó antes de terminar (puede haber superado el tiempo máximo). Probá de nuevo: lo ya leído quedó en la caché.",
        });
      }
    } catch {
      setAviso({
        tipo: "error",
        texto: "No se pudo conectar con el servidor. Probá de nuevo.",
      });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Stack spacing={3}>
      <Card component="form" onSubmit={enviar} noValidate>
        <CardContent sx={{ p: { xs: 2, sm: 4 } }}>
          <Typography variant="h5" component="h2" gutterBottom>
            Nuevo análisis
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Cargá el producto o rubro y entre {MIN_COMPETIDORES} y{" "}
            {MAX_COMPETIDORES} competidores con la URL de su sitio.
          </Typography>

          <Stack spacing={2.5}>
            <TextField
              label="Producto o rubro"
              placeholder="Ej.: software de facturación para pymes"
              slotProps={{ inputLabel: { shrink: true } }}
              value={rubro}
              onChange={(e) => {
                setRubro(e.target.value);
                limpiarError("rubro");
              }}
              error={Boolean(errores.rubro)}
              helperText={errores.rubro}
              required
              fullWidth
            />

            <TextField
              label="Contexto de comparación (opcional)"
              placeholder="Ej.: pymes de Córdoba con hasta 10 empleados; comparar planes mensuales"
              slotProps={{ inputLabel: { shrink: true } }}
              value={contexto}
              onChange={(e) => {
                setContexto(e.target.value);
                limpiarError("contexto");
              }}
              error={Boolean(errores.contexto)}
              helperText={
                errores.contexto ??
                "Ayuda a comparar de forma pareja. Si falta, el informe lo aclara en sus supuestos."
              }
              multiline
              minRows={2}
              fullWidth
            />

            <TextField
              label="Criterio de recomendación (opcional)"
              placeholder="Ej.: el precio más bajo; la mayor velocidad; el mejor soporte técnico"
              slotProps={{ inputLabel: { shrink: true } }}
              value={criterio}
              onChange={(e) => {
                setCriterio(e.target.value);
                limpiarError("criterio");
              }}
              error={Boolean(errores.criterio)}
              helperText={
                errores.criterio ??
                `Qué priorizar al recomendar qué comprar o contratar. Si lo dejás vacío: ${CRITERIO_POR_DEFECTO}.`
              }
              fullWidth
            />

            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 500, mb: 1.5 }}>
                Competidores ({competidores.length} de {MAX_COMPETIDORES})
              </Typography>

              <Stack spacing={1.5}>
                {competidores.map((c, i) => (
                  <Box
                    key={c.id}
                    sx={{
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 2,
                      p: 2,
                      display: "flex",
                      flexDirection: { xs: "column", sm: "row" },
                      gap: 1.5,
                      alignItems: { sm: "flex-start" },
                    }}
                  >
                    <TextField
                      label={`Competidor ${i + 1}`}
                      placeholder="Ej.: nombre de la marca"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={c.nombre}
                      onChange={(e) =>
                        cambiarCompetidor(i, "nombre", e.target.value)
                      }
                      error={Boolean(errores[`competidores.${i}.nombre`])}
                      helperText={errores[`competidores.${i}.nombre`]}
                      size="small"
                      sx={{ flex: 1 }}
                    />
                    <TextField
                      label="URL del sitio"
                      placeholder="Ej.: www.ejemplo.com"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={c.url}
                      onChange={(e) =>
                        cambiarCompetidor(i, "url", e.target.value)
                      }
                      error={Boolean(errores[`competidores.${i}.url`])}
                      helperText={errores[`competidores.${i}.url`]}
                      size="small"
                      type="url"
                      sx={{ flex: 1.5 }}
                    />
                    <Button
                      onClick={() => quitarCompetidor(i)}
                      disabled={competidores.length <= MIN_COMPETIDORES}
                      color="secondary"
                      sx={{ mt: { sm: 0.25 } }}
                    >
                      Quitar
                    </Button>
                  </Box>
                ))}
              </Stack>

              {errores.competidores && (
                <FormHelperText error sx={{ mt: 1 }}>
                  {errores.competidores}
                </FormHelperText>
              )}

              <Button
                variant="outlined"
                onClick={agregarCompetidor}
                disabled={competidores.length >= MAX_COMPETIDORES}
                sx={{ mt: 1.5 }}
              >
                + Agregar competidor
              </Button>
            </Box>

            <Box>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={forzarLectura}
                    onChange={(e) => setForzarLectura(e.target.checked)}
                  />
                }
                label="Forzar lectura nueva de los sitios"
              />
              <FormHelperText sx={{ mt: 0, ml: 4 }}>
                Si no la marcás, se reutilizan las páginas leídas en las últimas
                horas para no gastar créditos.
              </FormHelperText>
            </Box>

            {enviando && (
              <Box>
                <LinearProgress />
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 1 }}
                >
                  Analizando… {segundos} s (suele tardar entre 1 y 3 minutos)
                </Typography>
                <Box component="ul" sx={{ m: 0, mt: 1, pl: 3 }}>
                  {avances.map((a, i) => (
                    <Typography component="li" variant="body2" key={i}>
                      {a}
                    </Typography>
                  ))}
                </Box>
              </Box>
            )}

            {aviso && <Alert severity={aviso.tipo}>{aviso.texto}</Alert>}

            <Box>
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={enviando || bloqueado}
                startIcon={
                  enviando ? (
                    <CircularProgress size={18} color="inherit" />
                  ) : undefined
                }
              >
                {enviando ? "Analizando…" : "Analizar"}
              </Button>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      {informe && (
        <Box ref={resultadoRef} sx={{ scrollMarginTop: 80 }}>
          <ResultadoInforme informe={informe} />
        </Box>
      )}
    </Stack>
  );
}
