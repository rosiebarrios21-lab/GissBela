-- Catalogo publico: cualquiera con el enlace puede ver los productos,
-- pero SOLO las columnas pensadas para el cliente.
--
-- Se usan permisos por columna: el rol anon puede leer nombre, descripcion,
-- marca, foto y los precios de venta. NO puede leer precio de compra, stock,
-- margenes ni fechas (pedir esas columnas, o "*", da "permission denied").
-- Clientes, ventas y administradores siguen sin ningun acceso anonimo.

grant select (id, nombre, descripcion, marca_id, foto_path, precio_minorista, precio_mayorista)
  on public.productos to anon;

grant select (id, nombre) on public.marcas to anon;

create policy "productos: catalogo publico"
  on public.productos for select to anon
  using (true);

create policy "marcas: catalogo publico"
  on public.marcas for select to anon
  using (true);
