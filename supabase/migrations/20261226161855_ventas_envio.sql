-- Envio: la venta puede retirarse en el local o enviarse con un costo adicional.
-- total = subtotal - descuento + costo_envio (el descuento aplica solo a los productos).

alter table public.ventas
  add column con_envio boolean not null default false,
  add column costo_envio bigint not null default 0 check (costo_envio >= 0),
  add column direccion_envio text
    check (direccion_envio is null or char_length(direccion_envio) <= 300);

alter table public.ventas drop constraint ventas_total_coherente;
alter table public.ventas add constraint ventas_total_coherente
  check (total = subtotal - descuento + costo_envio);
alter table public.ventas add constraint ventas_envio_coherente
  check (con_envio or (costo_envio = 0 and direccion_envio is null));

comment on column public.ventas.costo_envio is 'Costo adicional de envio en guaranies (0 si retira en el local).';

-- Nueva firma (3 parametros de envio al final): se reemplaza la funcion anterior.
drop function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text);

create function public.registrar_venta(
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

  if (select count(*) <> count(distinct i.producto_id)
      from jsonb_to_recordset(p_items) as i(producto_id bigint)) then
    raise exception 'Un producto aparece repetido en la venta' using errcode = '22023';
  end if;

  -- Bloquea los productos para que dos ventas simultaneas no pisen el stock
  perform 1
  from public.productos p
  where p.id in (select i.producto_id from jsonb_to_recordset(p_items) as i(producto_id bigint))
  for update;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as i(producto_id bigint)
    left join public.productos p on p.id = i.producto_id
    where p.id is null
  ) then
    raise exception 'Algun producto ya no existe' using errcode = '23503';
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
    venta_id, producto_id, descripcion, cantidad, precio_unitario, stock_descontado
  )
  select v_venta_id, i.producto_id,
         -- Agrega la marca solo si el nombre no la incluye ya ("Crema X Dr. Rashel")
         left(
           case
             when m.nombre is null or strpos(lower(p.nombre), lower(m.nombre)) > 0 then p.nombre
             else p.nombre || ' · ' || m.nombre
           end,
           300
         ),
         i.cantidad, i.precio_unitario,
         least(i.cantidad, p.stock)
  from jsonb_to_recordset(p_items) as i(producto_id bigint, cantidad integer, precio_unitario bigint)
  join public.productos p on p.id = i.producto_id
  left join public.marcas m on m.id = p.marca_id;

  update public.productos p
  set stock = p.stock - vi.stock_descontado
  from public.venta_items vi
  where vi.venta_id = v_venta_id
    and vi.producto_id = p.id
    and vi.stock_descontado > 0;

  return v_venta_id;
end;
$$;

revoke execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text, boolean, bigint, text) from public, anon;
grant execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text, boolean, bigint, text) to authenticated;
