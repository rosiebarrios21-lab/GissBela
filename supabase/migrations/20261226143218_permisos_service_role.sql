-- En este proyecto las tablas nuevas no dan permisos de lectura/escritura
-- a service_role por defecto. Los scripts locales (crear-admin, pruebas)
-- usan la clave secreta, que actua como service_role y saltea RLS.
-- Esta clave nunca llega al navegador.
grant select, insert, update, delete
  on public.administradores, public.marcas, public.productos
  to service_role;
