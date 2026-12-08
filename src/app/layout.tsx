// Estructura común a todas las pantallas: idioma, tipografía, tema Material
// y la barra superior.
import { Suspense } from "react";
import type { Metadata } from "next";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import "@fontsource/roboto/400.css";
import "@fontsource/roboto/500.css";
import "@fontsource/roboto/700.css";
import theme from "@/theme";
import BotonSalir from "@/components/BotonSalir";

export const metadata: Metadata = {
  title: "Radar de competencia",
  description:
    "Compará competidores con una matriz de propuesta de valor, funcionalidades y precios, con la fuente de cada dato.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>
        <AppRouterCacheProvider>
          <ThemeProvider theme={theme}>
            {/* CssBaseline normaliza los estilos base del navegador */}
            <CssBaseline />
            <AppBar position="sticky">
              <Toolbar>
                <Typography
                  variant="h6"
                  component="span"
                  sx={{ fontWeight: 500, flexGrow: 1 }}
                >
                  Radar de competencia
                </Typography>
                {/* BotonSalir lee la ruta actual; en las rutas con datos
                    variables (como /informes/[id]) eso se resuelve al pedir
                    la página, así que va dentro de Suspense. */}
                <Suspense fallback={null}>
                  <BotonSalir />
                </Suspense>
              </Toolbar>
            </AppBar>
            {children}
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
