"use client";

// Tema visual de la app, al estilo Material Design (el sistema de diseño
// público de Google). Todos los componentes de MUI toman de acá los colores,
// la tipografía y las formas, así el estilo queda definido en un solo lugar.
import { createTheme } from "@mui/material/styles";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#1a73e8" }, // azul Material
    secondary: { main: "#5f6368" }, // gris de texto secundario
    background: { default: "#f8f9fa", paper: "#ffffff" },
    text: { primary: "#202124", secondary: "#5f6368" },
  },
  typography: {
    fontFamily: "Roboto, Arial, sans-serif",
    button: { textTransform: "none", fontWeight: 500 }, // botones sin MAYÚSCULAS
  },
  shape: { borderRadius: 8 },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 20, paddingInline: 20 } }, // botones "píldora"
    },
    MuiCard: {
      defaultProps: { variant: "outlined" },
      styleOverrides: { root: { borderRadius: 12 } },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: "inherit" },
      styleOverrides: {
        root: { backgroundColor: "#ffffff", borderBottom: "1px solid #dadce0" },
      },
    },
  },
});

export default theme;
