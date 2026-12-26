-- =====================================================================
-- Ventas: clientes, ventas e items.
-- El documento que se entrega es un comprobante interno (NO es factura legal).
-- Toda operacion requiere ser administrador (RLS con private.es_admin()).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------
create table public.clientes (
  id bigint generated always as identity primary key,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 150),
  ruc_ci text check (ruc_ci is null or char_length(btrim(ruc_ci)) between 1 and 20),
  telefono text check (telefono is null or char_length(telefono) <= 30),
  email text check (email is null or char_length(email) <= 150),
  direccion text check (direccion is null or char_length(direccion) <= 300),
  notas text check (notas is null or char_length(notas) <= 2000),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.clientes is 'Clientes para los comprobantes de venta.';
comment on column public.clientes.ruc_ci is 'RUC (con digito verificador) o cedula de identidad.';

-- Un mismo RUC/CI no puede repetirse (ignorando espacios y mayusculas).
create unique index clientes_ruc_ci_unico on public.clientes (upper(btrim(ruc_ci)))
  where ruc_ci is not null;
create index clientes_nombre_idx on public.clientes (lower(nombre));

create trigger clientes_actualizado_en
  before update on public.clientes
  for each row execute function private.tocar_actualizado_en();

-- ---------------------------------------------------------------------
-- Ventas
-- ---------------------------------------------------------------------
create table public.ventas (
  id bigint generated always as identity primary key,
  -- Cliente guardado (opcional). Si se borra el cliente, la venta conserva los datos copiados.
  cliente_id bigint references public.clientes (id) on delete set null,
  -- Copia de los datos del cliente al momento de la venta. Ambos null = "Sin nombre".
  cliente_nombre text check (cliente_nombre is null or char_length(cliente_nombre) <= 150),
  cliente_ruc_ci text check (cliente_ruc_ci is null or char_length(cliente_ruc_ci) <= 20),
  tipo_precio text not null check (tipo_precio in ('minorista', 'mayorista')),
  subtotal bigint not null check (subtotal >= 0),
  descuento bigint not null default 0 check (descuento >= 0),
  total bigint not null check (total >= 0),
  metodo_pago text not null check (metodo_pago in ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  notas text check (notas is null or char_length(notas) <= 1000),
  estado text not null default 'finalizada' check (estado in ('finalizada', 'anulada')),
  anulada_en timestamptz,
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint ventas_total_coherente check (total = subtotal - descuento)
);

comment on table public.ventas is 'Ventas registradas. Comprobante interno, sin validez fiscal.';

create index ventas_creado_en_idx on public.ventas (creado_en desc);
create index ventas_cliente_id_idx on public.ventas (cliente_id);
create index ventas_creado_por_idx on public.ventas (creado_por);

-- ---------------------------------------------------------------------
-- Items de venta
-- ---------------------------------------------------------------------
create table public.venta_items (
  id bigint generated always as identity primary key,
  venta_id bigint not null references public.ventas (id) on delete cascade,
  -- Si se borra el producto, el item conserva la descripcion copiada.
  producto_id bigint references public.productos (id) on delete set null,
  descripcion text not null check (char_length(descripcion) between 1 and 300),
  cantidad integer not null check (cantidad > 0),
  precio_unitario bigint not null check (precio_unitario >= 0),
  subtotal bigint generated always as (cantidad * precio_unitario) stored
);

create index venta_items_venta_id_idx on public.venta_items (venta_id);
create index venta_items_producto_id_idx on public.venta_items (producto_id);

-- ---------------------------------------------------------------------
-- RLS: solo administradores
-- ---------------------------------------------------------------------
alter table public.clientes enable row level security;
alter table public.ventas enable row level security;
alter table public.venta_items enable row level security;

create policy "admins ven clientes" on public.clientes
  for select to authenticated using ((select private.es_admin()));
create policy "admins crean clientes" on public.clientes
  for insert to authenticated with check ((select private.es_admin()));
create policy "admins editan clientes" on public.clientes
  for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()));
create policy "admins borran clientes" on public.clientes
  for delete to authenticated using ((select private.es_admin()));

-- Ventas e items: se crean y anulan solo mediante las funciones de abajo
-- (para que totales y stock queden siempre coherentes). Por eso no hay
-- politica de delete y el update queda limitado por permisos de columna.
create policy "admins ven ventas" on public.ventas
  for select to authenticated using ((select private.es_admin()));
create policy "admins crean ventas" on public.ventas
  for insert to authenticated with check ((select private.es_admin()));
create policy "admins anulan ventas" on public.ventas
  for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()));

create policy "admins ven items" on public.venta_items
  for select to authenticated using ((select private.es_admin()));
create policy "admins crean items" on public.venta_items
  for insert to authenticated with check ((select private.es_admin()));

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
revoke all on public.clientes, public.ventas, public.venta_items from public, anon, authenticated;

grant select, insert, update, delete on public.clientes to authenticated;
grant select on public.ventas, public.venta_items to authenticated;
-- Desde la API solo se puede tocar estado/anulada_en/notas; insertar va por la funcion.
grant update (estado, anulada_en, notas) on public.ventas to authenticated;

grant select, insert, update, delete on public.clientes, public.ventas, public.venta_items to service_role;

-- ---------------------------------------------------------------------
-- Funcion: registrar una venta completa (atomica)
-- SECURITY INVOKER: corre con los permisos del usuario, asi aplica RLS.
-- Los totales se calculan aca, no se confia en lo que manda el navegador.
-- ---------------------------------------------------------------------
create or replace function public.registrar_venta(
  p_items jsonb,
  p_tipo_precio text,
  p_metodo_pago text,
  p_cliente_id bigint default null,
  p_cliente_nombre text default null,
  p_cliente_ruc_ci text default null,
  p_descuento bigint default 0,
  p_notas text default null
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_venta_id bigint;
  v_subtotal bigint;
  v_nombre text := nullif(btrim(p_cliente_nombre), '');
  v_ruc text := nullif(btrim(p_cliente_ruc_ci), '');
begin
  if not (select private.es_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos' using errcode = '22023';
  end if;

  -- Datos del cliente guardado (prevalecen sobre lo escrito a mano)
  if p_cliente_id is not null then
    select c.nombre, c.ruc_ci into v_nombre, v_ruc
    from public.clientes c where c.id = p_cliente_id;
    if not found then
      raise exception 'El cliente no existe' using errcode = '23503';
    end if;
  end if;

  -- Items validados: producto existente, cantidad > 0, precio >= 0
  if exists (select 1 from jsonb_to_recordset(p_items) as i(producto_id bigint, cantidad integer, precio_unitario bigint) where cantidad is null or cantidad <= 0
             or precio_unitario is null or precio_unitario < 0 or producto_id is null) then
    raise exception 'Hay productos con cantidad o precio invalidos' using errcode = '22023';
  end if;

  if exists (select 1 from jsonb_to_recordset(p_items) as i(producto_id bigint, cantidad integer, precio_unitario bigint) left join public.productos p on p.id = i.producto_id where p.id is null) then
    raise exception 'Algun producto ya no existe' using errcode = '23503';
  end if;

  select sum(cantidad * precio_unitario) into v_subtotal from jsonb_to_recordset(p_items) as i(producto_id bigint, cantidad integer, precio_unitario bigint);

  if coalesce(p_descuento, 0) < 0 or coalesce(p_descuento, 0) > v_subtotal then
    raise exception 'El descuento no puede superar el subtotal' using errcode = '23514';
  end if;

  insert into public.ventas (
    cliente_id, cliente_nombre, cliente_ruc_ci, tipo_precio,
    subtotal, descuento, total, metodo_pago, notas
  ) values (
    p_cliente_id, v_nombre, v_ruc, p_tipo_precio,
    v_subtotal, coalesce(p_descuento, 0), v_subtotal - coalesce(p_descuento, 0),
    p_metodo_pago, nullif(btrim(p_notas), '')
  )
  returning id into v_venta_id;

  insert into public.venta_items (venta_id, producto_id, descripcion, cantidad, precio_unitario)
  select v_venta_id, i.producto_id,
         left(p.nombre || coalesce(' · ' || m.nombre, ''), 300),
         i.cantidad, i.precio_unitario
  from jsonb_to_recordset(p_items) as i(producto_id bigint, cantidad integer, precio_unitario bigint)
  join public.productos p on p.id = i.producto_id
  left join public.marcas m on m.id = p.marca_id;

  -- Descontar stock (si no alcanza, queda en 0: la venta se registra igual)
  update public.productos p
  set stock = greatest(p.stock - t.cantidad, 0)
  from (select producto_id, sum(cantidad) as cantidad from jsonb_to_recordset(p_items) as i(producto_id bigint, cantidad integer, precio_unitario bigint) group by producto_id) t
  where p.id = t.producto_id;

  return v_venta_id;
end;
$$;

comment on function public.registrar_venta is
  'Registra una venta con sus items, calcula totales y descuenta stock en una sola transaccion.';

-- ---------------------------------------------------------------------
-- Funcion: anular una venta (devuelve el stock)
-- ---------------------------------------------------------------------
create or replace function public.anular_venta(p_venta_id bigint)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select private.es_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  update public.ventas
  set estado = 'anulada', anulada_en = now()
  where id = p_venta_id and estado = 'finalizada';

  if not found then
    raise exception 'La venta no existe o ya estaba anulada' using errcode = '22023';
  end if;

  update public.productos p
  set stock = p.stock + t.cantidad
  from (
    select producto_id, sum(cantidad) as cantidad
    from public.venta_items
    where venta_id = p_venta_id and producto_id is not null
    group by producto_id
  ) t
  where p.id = t.producto_id;
end;
$$;

revoke execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text) from public, anon;
revoke execute on function public.anular_venta(bigint) from public, anon;
grant execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text) to authenticated;
grant execute on function public.anular_venta(bigint) to authenticated;
