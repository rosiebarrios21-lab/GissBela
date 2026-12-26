-- Las ventas solo se crean y anulan con registrar_venta / anular_venta.
-- Ambas pasan a SECURITY DEFINER (verifican ser admin al inicio y usan search_path vacio),
-- y se quitan los permisos de escritura directa sobre ventas desde la API.

alter function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text) security definer;
alter function public.anular_venta(bigint) security definer;

-- Sin escritura directa: ni insert de ventas/items ni update de ventas.
drop policy if exists "admins crean ventas" on public.ventas;
drop policy if exists "admins anulan ventas" on public.ventas;
drop policy if exists "admins crean items" on public.venta_items;
revoke update on public.ventas from authenticated;

-- Execute solo para usuarios autenticados (la funcion ademas exige ser admin).
revoke execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text) from public, anon;
revoke execute on function public.anular_venta(bigint) from public, anon;
grant execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text) to authenticated;
grant execute on function public.anular_venta(bigint) to authenticated;
