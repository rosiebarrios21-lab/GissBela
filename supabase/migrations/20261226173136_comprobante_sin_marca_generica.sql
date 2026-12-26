-- El comprobante no muestra la marca comodin "Sin marca" ("Producto X · Sin marca" -> "Producto X").
-- Se redefine registrar_venta completa; mantiene SECURITY DEFINER y los permisos.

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
         -- Agrega la marca solo si no es "Sin marca" y el nombre no la incluye ya; el tono al final
         left(
           case
             when m.nombre is null
               or lower(btrim(m.nombre)) = 'sin marca'
               or strpos(lower(p.nombre), lower(m.nombre)) > 0 then p.nombre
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

revoke execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text, boolean, bigint, text) from public, anon;
grant execute on function public.registrar_venta(jsonb, text, text, bigint, text, text, bigint, text, boolean, bigint, text) to authenticated;
