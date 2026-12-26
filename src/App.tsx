import { createBrowserRouter, Navigate, RouterProvider } from "react-router"

import { RutaProtegida } from "@/auth/RutaProtegida"
import { AppLayout } from "@/components/layout/AppLayout"
import { CatalogoPage } from "@/pages/CatalogoPage"
import { CatalogoPanelPage } from "@/pages/CatalogoPanelPage"
import { LoginPage } from "@/pages/LoginPage"
import { ClientesPage } from "@/pages/ClientesPage"
import { MarcasPage } from "@/pages/MarcasPage"
import { NuevaVentaPage } from "@/pages/NuevaVentaPage"
import { ProductosPage } from "@/pages/ProductosPage"
import { VentaDetallePage } from "@/pages/VentaDetallePage"
import { VentasPage } from "@/pages/VentasPage"
import { ReportesPage } from "@/pages/ReportesPage"

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  // Publico: se comparte con los clientes, no pide inicio de sesion.
  // /catalogo/<id> abre un producto (tiene su propia vista previa al compartir).
  { path: "/catalogo/:id?", element: <CatalogoPage /> },
  {
    element: <RutaProtegida />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/productos" replace /> },
          { path: "ventas", element: <VentasPage /> },
          { path: "reportes", element: <ReportesPage /> },
          { path: "ventas/nueva", element: <NuevaVentaPage /> },
          { path: "ventas/:id", element: <VentaDetallePage /> },
          { path: "productos", element: <ProductosPage /> },
          { path: "ver-catalogo", element: <CatalogoPanelPage /> },
          { path: "clientes", element: <ClientesPage /> },
          { path: "marcas", element: <MarcasPage /> },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/productos" replace /> },
])

export function App() {
  return <RouterProvider router={router} />
}

export default App
