import { createBrowserRouter, Navigate, RouterProvider } from "react-router"

import { RutaProtegida } from "@/auth/RutaProtegida"
import { AppLayout } from "@/components/layout/AppLayout"
import { LoginPage } from "@/pages/LoginPage"
import { ClientesPage } from "@/pages/ClientesPage"
import { MarcasPage } from "@/pages/MarcasPage"
import { NuevaVentaPage } from "@/pages/NuevaVentaPage"
import { ProductosPage } from "@/pages/ProductosPage"
import { VentaDetallePage } from "@/pages/VentaDetallePage"
import { VentasPage } from "@/pages/VentasPage"

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <RutaProtegida />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <Navigate to="/productos" replace /> },
          { path: "ventas", element: <VentasPage /> },
          { path: "ventas/nueva", element: <NuevaVentaPage /> },
          { path: "ventas/:id", element: <VentaDetallePage /> },
          { path: "productos", element: <ProductosPage /> },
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
