-- Tonos (variantes de color) por producto, con stock propio.
-- - Si un producto tiene tonos, su stock es la suma del stock de sus tonos (lo mantiene un trigger).
-- - La venta registra el tono vendido y descuenta del stock de ese tono.
-- - El catalogo publico ve el nombre de los tonos, nunca su stock.

-- ---------------------------------------------------------------------
-- Tabla
-- ---------------------------------------------------------------------
create table public.producto_tonos (
  id             bigint generated always as identity primary key,
  producto_id    bigint not null references public.productos (id) on delete cascade,
  nombre         text not null
                 constraint producto_tonos_nombre_largo check (char_length(btrim(nombre)) between 1 and 60),
  stock          integer not null default 0 constraint producto_tonos_stock_positivo check (stock >= 0),
  orden          integer not null default 0,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.producto_tonos is 'Tonos (colores) de un producto, con stock propio.';

create index producto_tonos_producto_id_idx on public.producto_tonos (producto_id, orden);
create unique index producto_tonos_nombre_unico
  on public.producto_tonos (producto_id, lower(btrim(nombre)));

create trigger producto_tonos_actualizado_en
  before update on public.producto_tonos
  for each row execute function private.tocar_actualizado_en();

-- ---------------------------------------------------------------------
-- Stock del producto = suma de sus tonos
-- ---------------------------------------------------------------------
create function private.sincronizar_stock_tonos()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ids bigint[];
begin
  if tg_op = 'DELETE' then
    v_ids := array[old.producto_id];
  elsif tg_op = 'UPDATE' and new.producto_id <> old.producto_id then
    v_ids := array[old.producto_id, new.producto_id];
  else
    v_ids := array[new.producto_id];
  end if;

  update public.productos p
  set stock = coalesce((select sum(t.stock) from public.producto_tonos t where t.producto_id = p.id), 0)
  where p.id = any (v_ids);

  return null;
end;
$$;

revoke execute on function private.sincronizar_stock_tonos() from public, anon, authenticated;

create trigger producto_tonos_sincronizar_stock
  after insert or update of stock, producto_id or delete on public.producto_tonos
  for each row execute function private.sincronizar_stock_tonos();

-- ---------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------
alter table public.producto_tonos enable row level security;

revoke all on public.producto_tonos from public, anon, authenticated;
grant select, insert, update, delete on public.producto_tonos to authenticated;
grant all on public.producto_tonos to service_role;
-- Catalogo publico: solo nombre y orden (no stock)
grant select (id, producto_id, nombre, orden) on public.producto_tonos to anon;

create policy "tonos: admins leen"   on public.producto_tonos for select to authenticated using ((select private.es_admin()));
create policy "tonos: admins crean"  on public.producto_tonos for insert to authenticated with check ((select private.es_admin()));
create policy "tonos: admins editan" on public.producto_tonos for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()));
create policy "tonos: admins borran" on public.producto_tonos for delete to authenticated using ((select private.es_admin()));
create policy "tonos: catalogo publico" on public.producto_tonos for select to anon using (true);

-- ---------------------------------------------------------------------
-- Ventas: el item guarda el tono
-- ---------------------------------------------------------------------
alter table public.venta_items
  add column tono_id bigint references public.producto_tonos (id) on delete set null;

create index venta_items_tono_id_idx on public.venta_items (tono_id);

-- El mismo producto puede venderse en varios tonos dentro de una venta
drop index public.venta_items_venta_producto_unico;
create unique index venta_items_venta_producto_tono_unico
  on public.venta_items (venta_id, producto_id, coalesce(tono_id, 0));

create or replace function public.registrar_venta(
  p_items jsonb,
  p_tipo_precio text,
  p_metodo_pago text,
  p_cliente_id bigint default null,
  p_cliente_nombre text default null,
  p_cliente_ruc_ci text default null,
  p_descuento bigint default 0,
  p_notas text default null,
  p_con_envio boolean default false,
  p_costo_envio bigint default 0,
  p_direccion_envio text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venta_id bigint;
  v_subtotal bigint;
  v_nombre text := nullif(btrim(p_cliente_nombre), '');
  v_ruc text := nullif(btrim(p_cliente_ruc_ci), '');
  v_con_envio boolean := coalesce(p_con_envio, false);
  v_costo_envio bigint := case when coalesce(p_con_envio, false) then coalesce(p_costo_envio, 0) else 0 end;
  v_direccion text := case when coalesce(p_con_envio, false) then nullif(btrim(p_direccion_envio), '') end;
  v_sin_tono text;
begin
  if not (select private.es_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos' using errcode = '22023';
  end if;

  if p_cliente_id is not null then
    select c.nombre, c.ruc_ci into v_nombre, v_ruc
    from public.clientes c where c.id = p_cliente_id;
    if not found then
      raise exception 'El cliente no existe' using errcode = '23503';
    end if;
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as i(producto_id bigint, cantidad integer, precio_unitario bigint)
    where i.cantidad is null or i.cantidad <= 0
       or i.precio_unitario is null or i.precio_unitario < 0
       or i.producto_id is null
  ) then
    raise exception 'Hay productos con cantidad o precio invalidos' using errcode = '22023';
  end if;

  if (select count(*) <> count(distinct (i.producto_id, coalesce(i.tono_id, 0)))
      from jsonb_to_recordset(p_items) as i(producto_id bigint, tono_id bigint)) then
    raise exception 'Un producto aparece repetido en la venta' using errcode = '22023';
  end if;

  -- Bloquea productos y tonos para que dos ventas simultaneas no pisen el stock
  perform 1
  from public.productos p
  where p.id in (select i.producto_id from jsonb_to_recordset(p_items) as i(producto_id bigint))
  for update;

  perform 1
  from public.producto_tonos t
  where t.producto_id in (select i.producto_id from jsonb_to_recordset(p_items) as i(producto_id bigint))
  for update;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as i(producto_id bigint)
    left join public.productos p on p.id = i.producto_id
    where p.id is null
  ) then
    raise exception 'Algun producto ya no existe' using errcode = '23503';
  end if;

  -- El tono tiene que ser de ese producto
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as i(producto_id bigint, tono_id bigint)
    left join public.producto_tonos t on t.id = i.tono_id and t.producto_id = i.producto_id
    where i.tono_id is not null and t.id is null
  ) then
    raise exception 'Algun tono no corresponde a su producto o ya no existe' using errcode = '23503';
  end if;

  -- Si el producto tiene tonos, hay que elegir uno
  select p.nombre into v_sin_tono
  from jsonb_to_recordset(p_items) as i(producto_id bigint, tono_id bigint)
  join public.productos p on p.id = i.producto_id
  where i.tono_id is null
    and exists (select 1 from public.producto_tonos t where t.producto_id = i.producto_id)
  limit 1;
  if v_sin_tono is not null then
    raise exception 'Elegí el tono de "%"', v_sin_tono using errcode = '22023';
  end if;

  select sum(i.cantidad * i.precio_unitario) into v_subtotal
  from jsonb_to_recordset(p_items) as i(cantidad integer, precio_unitario bigint);

  if coalesce(p_descuento, 0) < 0 or coalesce(p_descuento, 0) > v_subtotal then
    raise exception 'El descuento no puede superar el subtotal' using errcode = '23514';
  end if;

  if v_costo_envio < 0 then
    raise exception 'El costo de envío no puede ser negativo' using errcode = '22023';
  end if;

  insert into public.ventas (
    cliente_id, cliente_nombre, cliente_ruc_ci, tipo_precio,
    subtotal, descuento, total, metodo_pago, notas,
    con_envio, costo_envio, direccion_envio
  ) values (
    p_cliente_id, v_nombre, v_ruc, p_tipo_precio,
    v_subtotal, coalesce(p_descuento, 0), v_subtotal - coalesce(p_descuento, 0) + v_costo_envio,
    p_metodo_pago, nullif(btrim(p_notas), ''),
    v_con_envio, v_costo_envio, v_direccion
  )
  returning id into v_venta_id;

  insert into public.venta_items (
    venta_id, producto_id, tono_id, descripcion, cantidad, precio_unitario, stock_descontado
  )
  select v_venta_id, i.producto_id, i.tono_id,
         -- Agrega la marca solo si el nombre no la incluye ya, y el tono al final
         left(
           case
             when m.nombre is null or strpos(lower(p.nombre), lower(m.nombre)) > 0 then p.nombre
             else p.nombre || ' · ' || m.nombre
           end
           || coalesce(' - Tono ' || t.nombre, ''),
           300
         ),
         i.cantidad, i.precio_unitario,
         least(i.cantidad, case when t.id is null then p.stock else t.stock end)
  from jsonb_to_recordset(p_items) as i(producto_id bigint, tono_id bigint, cantidad integer, precio_unitario bigint)
  join public.productos p on p.id = i.producto_id
  left join public.marcas m on m.id = p.marca_id
  left join public.producto_tonos t on t.id = i.tono_id;

  -- Descuenta del tono (el trigger actualiza el stock total del producto)
  update public.producto_tonos t
  set stock = t.stock - vi.stock_descontado
  from public.venta_items vi
  where vi.venta_id = v_venta_id
    and vi.tono_id = t.id
    and vi.stock_descontado > 0;

  -- Productos sin tonos: descuenta directo
  update public.productos p
  set stock = p.stock - vi.stock_descontado
  from public.venta_items vi
  where vi.venta_id = v_venta_id
    and vi.producto_id = p.id
    and vi.tono_id is null
    and vi.stock_descontado > 0;

  return v_venta_id;
end;
$$;

create or replace function public.anular_venta(p_venta_id bigint)
returns void
language plpgsql
security definer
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

  -- Devuelve solo lo que realmente se desconto: al tono si lo tiene...
  update public.producto_tonos t
  set stock = t.stock + vi.stock_descontado
  from public.venta_items vi
  where vi.venta_id = p_venta_id
    and vi.tono_id = t.id
    and vi.stock_descontado > 0;

  -- ...o al producto, si se vendio sin tono y el producto sigue sin tonos
  -- (si ahora tiene tonos, su stock es la suma de ellos y no se toca).
  update public.productos p
  set stock = p.stock + vi.stock_descontado
  from public.venta_items vi
  where vi.venta_id = p_venta_id
    and vi.producto_id = p.id
    and vi.tono_id is null
    and vi.stock_descontado > 0
    and not exists (select 1 from public.producto_tonos t where t.producto_id = p.id);
end;
$$;

revoke execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text, boolean, bigint, text) from public, anon;
grant execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text, boolean, bigint, text) to authenticated;
revoke execute on function public.anular_venta(bigint) from public, anon;
grant execute on function public.anular_venta(bigint) to authenticated;
