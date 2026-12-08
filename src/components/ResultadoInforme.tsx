"use client";

// Muestra la matriz comparativa: propuesta de valor, funcionalidades y precios
// de cada competidor. Cada dato lleva su fuente, su fecha de lectura y el
// resultado de la verificación. Después de los precios, la recomendación de
// compra; al final, "Supuestos y aclaraciones" y costos.
import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import {
  NO_ENCONTRADO,
  type Dato,
  type Informe,
  type Verificacion,
} from "@/lib/esquema";

/** Fecha en formato AAAA-MM-DD, según el reloj de quien mira el informe. */
const fecha = (iso: string) => new Date(iso).toLocaleDateString("sv-SE");
const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
  });

/** URL corta para mostrar: dominio + ruta, sin "https://" ni "www.". */
function urlCorta(url: string) {
  try {
    const u = new URL(url);
    const texto =
      u.hostname.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname);
    return texto.length > 45 ? texto.slice(0, 44) + "…" : texto;
  } catch {
    return url;
  }
}

const ETIQUETAS: Record<
  Verificacion,
  {
    texto: string;
    color: "success" | "warning" | "error" | "default";
    ayuda: string;
  }
> = {
  verificado: {
    texto: "Verificado",
    color: "success",
    ayuda:
      "La cita que respalda el dato aparece textual en la página de origen.",
  },
  cita_no_hallada: {
    texto: "Revisar",
    color: "warning",
    ayuda:
      "La página existe, pero la cita no aparece textual. Conviene revisarlo en la fuente.",
  },
  fuente_desconocida: {
    texto: "Fuente no verificada",
    color: "error",
    ayuda:
      "La URL indicada no es ninguna de las páginas leídas. Tomá este dato con cautela.",
  },
  no_encontrado: {
    texto: "No encontrado",
    color: "default",
    ayuda: "El dato no aparece en las páginas leídas.",
  },
};

/** Un dato con su fuente, fecha y verificación. */
function DatoCelda({
  dato,
  compacto = false,
}: {
  dato: Dato;
  compacto?: boolean;
}) {
  const faltante =
    dato.verificacion === "no_encontrado" || dato.valor === NO_ENCONTRADO;
  const etiqueta = ETIQUETAS[dato.verificacion];
  return (
    <Box>
      <Typography
        variant={compacto ? "body2" : "body1"}
        sx={
          faltante ? { color: "text.disabled", fontStyle: "italic" } : undefined
        }
      >
        {faltante ? NO_ENCONTRADO : dato.valor}
      </Typography>
      <Stack
        direction="row"
        spacing={0.75}
        sx={{ mt: 0.5, alignItems: "center", flexWrap: "wrap", rowGap: 0.5 }}
      >
        <Tooltip
          title={
            <>
              {etiqueta.ayuda}
              {dato.cita && (
                <>
                  <br />
                  <br />
                  Cita: “{dato.cita}”
                </>
              )}
            </>
          }
          arrow
        >
          <Chip
            label={etiqueta.texto}
            color={etiqueta.color}
            size="small"
            variant="outlined"
          />
        </Tooltip>
        {dato.urlFuente && (
          <Link
            href={dato.urlFuente}
            target="_blank"
            rel="noopener noreferrer"
            variant="caption"
          >
            {faltante ? "página leída, sin el dato" : urlCorta(dato.urlFuente)}
          </Link>
        )}
        {dato.leidoEn && (
          <Typography variant="caption" color="text.secondary">
            leído {fecha(dato.leidoEn)}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}

/** Leyenda de las etiquetas de verificación (se muestra al pasar el mouse por el encabezado). */
function LeyendaEtiquetas() {
  const orden: Verificacion[] = [
    "verificado",
    "cita_no_hallada",
    "fuente_desconocida",
    "no_encontrado",
  ];
  return (
    <Box sx={{ p: 1 }}>
      <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
        Qué significa cada etiqueta
      </Typography>
      <Stack spacing={1.5}>
        {orden.map((v) => (
          <Stack
            key={v}
            direction="row"
            spacing={1.5}
            sx={{ alignItems: "flex-start" }}
          >
            <Chip
              label={ETIQUETAS[v].texto}
              color={ETIQUETAS[v].color}
              size="small"
              variant="outlined"
              sx={{ flexShrink: 0, minWidth: 96 }}
            />
            <Typography variant="body2">{ETIQUETAS[v].ayuda}</Typography>
          </Stack>
        ))}
      </Stack>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: "block", mt: 1.5 }}
      >
        La app comprueba cada dato buscando, en la página indicada, la frase que
        lo respalda.
      </Typography>
    </Box>
  );
}

function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="h6" component="h3" gutterBottom>
          {titulo}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

function descargarJson(informe: Informe) {
  const blob = new Blob([JSON.stringify(informe, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `radar-${fecha(informe.generadoEn)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ResultadoInforme({ informe }: { informe: Informe }) {
  const { competidores } = informe;
  const todos = competidores.flatMap((c) => [
    c.propuestaDeValor,
    ...c.funcionalidades,
    ...c.precios.flatMap((p) => [
      p.precioRegular,
      p.precioPromocional,
      p.vigenciaPromocion,
      p.condiciones,
      p.moneda,
      p.impuestos,
    ]),
  ]);
  const cuenta = (v: Verificacion) =>
    todos.filter((d) => d.verificacion === v).length;
  const supuestos = [
    ...informe.supuestosDelModelo,
    ...informe.supuestosDeLaApp,
  ];
  const anchoColumna = { minWidth: 260, verticalAlign: "top" } as const;

  return (
    <Stack spacing={3}>
      {/* Encabezado: al pasar el mouse muestra qué significa cada etiqueta */}
      <Tooltip
        title={<LeyendaEtiquetas />}
        placement="bottom-start"
        enterDelay={300}
        slotProps={{
          tooltip: {
            sx: {
              bgcolor: "background.paper",
              color: "text.primary",
              border: 1,
              borderColor: "divider",
              boxShadow: 3,
              maxWidth: 480,
            },
          },
        }}
      >
        <Card sx={{ cursor: "help" }}>
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              sx={{ justifyContent: "space-between" }}
            >
              <Box>
                <Typography variant="h5" component="h2">
                  Matriz comparativa: {informe.rubro}
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                  {informe.contexto || "Sin contexto de comparación"} · Generado
                  el {fechaYHora(informe.generadoEn)}
                </Typography>
              </Box>
              <Box>
                <Button
                  variant="outlined"
                  onClick={() => descargarJson(informe)}
                >
                  Descargar (JSON)
                </Button>
              </Box>
            </Stack>
            <Stack
              direction="row"
              spacing={1}
              sx={{ mt: 2, flexWrap: "wrap", rowGap: 1 }}
            >
              <Chip
                label={`${cuenta("verificado")} verificados`}
                color="success"
                size="small"
                variant="outlined"
              />
              <Chip
                label={`${cuenta("no_encontrado")} no encontrados`}
                size="small"
                variant="outlined"
              />
              {cuenta("cita_no_hallada") > 0 && (
                <Chip
                  label={`${cuenta("cita_no_hallada")} para revisar`}
                  color="warning"
                  size="small"
                  variant="outlined"
                />
              )}
              {cuenta("fuente_desconocida") > 0 && (
                <Chip
                  label={`${cuenta("fuente_desconocida")} con fuente no verificada`}
                  color="error"
                  size="small"
                  variant="outlined"
                />
              )}
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              Pasá el mouse por este recuadro para ver qué significa cada
              etiqueta, y sobre la etiqueta de cada dato para ver la cita de la
              página que lo respalda.
            </Typography>
          </CardContent>
        </Card>
      </Tooltip>

      {/* Propuesta de valor y funcionalidades: una columna por competidor */}
      <Seccion titulo="Propuesta de valor y funcionalidades">
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 150 }} />
                {competidores.map((c) => (
                  <TableCell key={c.nombre} sx={anchoColumna}>
                    <Typography sx={{ fontWeight: 500 }}>{c.nombre}</Typography>
                    <Link
                      href={c.urlSitio}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="caption"
                    >
                      {urlCorta(c.urlSitio)}
                    </Link>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell sx={{ verticalAlign: "top", fontWeight: 500 }}>
                  Propuesta de valor
                </TableCell>
                {competidores.map((c) => (
                  <TableCell key={c.nombre} sx={anchoColumna}>
                    <DatoCelda dato={c.propuestaDeValor} />
                  </TableCell>
                ))}
              </TableRow>
              <TableRow>
                <TableCell sx={{ verticalAlign: "top", fontWeight: 500 }}>
                  Funcionalidades
                </TableCell>
                {competidores.map((c) => (
                  <TableCell key={c.nombre} sx={anchoColumna}>
                    {c.funcionalidades.length === 0 ? (
                      <Typography
                        variant="body2"
                        sx={{ color: "text.disabled", fontStyle: "italic" }}
                      >
                        {NO_ENCONTRADO}
                      </Typography>
                    ) : (
                      <Stack spacing={1.5} divider={<Divider flexItem />}>
                        {c.funcionalidades.map((f, i) => (
                          <DatoCelda key={i} dato={f} compacto />
                        ))}
                      </Stack>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Seccion>

      {/* Precios: una tabla por competidor */}
      <Seccion titulo="Precios">
        <Stack spacing={3}>
          {competidores.map((c) => (
            <Box key={c.nombre}>
              <Typography variant="subtitle1" sx={{ fontWeight: 500, mb: 1 }}>
                {c.nombre}
              </Typography>
              {c.precios.length === 0 ? (
                <Typography
                  variant="body2"
                  sx={{ color: "text.disabled", fontStyle: "italic" }}
                >
                  {NO_ENCONTRADO}: las páginas leídas no publican precios.
                </Typography>
              ) : (
                <TableContainer
                  sx={{ border: 1, borderColor: "divider", borderRadius: 2 }}
                >
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        {[
                          "Plan",
                          "Precio regular",
                          "Precio promocional",
                          "Vigencia de la promo",
                          "Condiciones",
                          "Moneda",
                          "Impuestos",
                        ].map((t) => (
                          <TableCell
                            key={t}
                            sx={{ fontWeight: 500, whiteSpace: "nowrap" }}
                          >
                            {t}
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {c.precios.map((p, i) => (
                        <TableRow
                          key={i}
                          sx={{ "& td": { verticalAlign: "top" } }}
                        >
                          <TableCell sx={{ fontWeight: 500, minWidth: 140 }}>
                            {p.nombrePlan}
                          </TableCell>
                          <TableCell sx={{ minWidth: 170 }}>
                            <DatoCelda dato={p.precioRegular} compacto />
                          </TableCell>
                          <TableCell sx={{ minWidth: 170 }}>
                            <DatoCelda dato={p.precioPromocional} compacto />
                          </TableCell>
                          <TableCell sx={{ minWidth: 170 }}>
                            <DatoCelda dato={p.vigenciaPromocion} compacto />
                          </TableCell>
                          <TableCell sx={{ minWidth: 220 }}>
                            <DatoCelda dato={p.condiciones} compacto />
                          </TableCell>
                          <TableCell sx={{ minWidth: 130 }}>
                            <DatoCelda dato={p.moneda} compacto />
                          </TableCell>
                          <TableCell sx={{ minWidth: 170 }}>
                            <DatoCelda dato={p.impuestos} compacto />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          ))}
        </Stack>
      </Seccion>

      {/* Recomendación de compra o contratación (después de los precios) */}
      {informe.recomendacion && (
        <Seccion titulo="Recomendación">
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Criterio: {informe.recomendacion.criterio}
            {informe.recomendacion.criterioPorDefecto && " (por defecto)"}
          </Typography>
          <Typography sx={{ whiteSpace: "pre-line" }}>
            {informe.recomendacion.texto}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: "block", mt: 1.5 }}
          >
            Surge solo de lo que cada sitio publica en las páginas leídas. Antes
            de decidir, revisá los supuestos y aclaraciones de abajo.
          </Typography>
        </Seccion>
      )}

      {/* Supuestos y aclaraciones (exigido en cada informe) */}
      <Seccion titulo="Supuestos y aclaraciones">
        <Box component="ul" sx={{ m: 0, pl: 3, "& li": { mb: 1 } }}>
          {supuestos.map((s, i) => (
            <Typography component="li" key={i} variant="body2">
              {s}
            </Typography>
          ))}
        </Box>
      </Seccion>

      {/* Páginas leídas por competidor */}
      <Seccion titulo="Páginas leídas">
        <Stack spacing={2}>
          {competidores.map((c) => (
            <Box key={c.nombre}>
              <Typography variant="subtitle2">{c.nombre}</Typography>
              {c.paginasLeidas.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No se pudo leer ninguna página.
                </Typography>
              ) : (
                <Box component="ul" sx={{ m: 0, pl: 3 }}>
                  {c.paginasLeidas.map((p) => (
                    <Typography component="li" key={p.url} variant="body2">
                      <Link
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {p.titulo || urlCorta(p.url)}
                      </Link>{" "}
                      <Typography
                        component="span"
                        variant="caption"
                        color="text.secondary"
                      >
                        · leída {fecha(p.leidoEn)} ·{" "}
                        {p.origen === "cache" ? "de la caché" : "lectura nueva"}
                      </Typography>
                    </Typography>
                  ))}
                </Box>
              )}
            </Box>
          ))}
        </Stack>
      </Seccion>

      {/* Costos del análisis */}
      <Typography variant="body2" color="text.secondary" sx={{ px: 1 }}>
        Costo de este análisis: {informe.costos.creditosFirecrawl} créditos de
        Firecrawl ·{" "}
        {(
          informe.costos.tokensEntrada + informe.costos.tokensSalida
        ).toLocaleString("es-AR")}{" "}
        tokens de Claude
        {informe.costos.dolaresClaude !== null &&
          ` (≈ US$ ${informe.costos.dolaresClaude.toLocaleString("es-AR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })})`}{" "}
        · modelo {informe.modelo}
      </Typography>
    </Stack>
  );
}
