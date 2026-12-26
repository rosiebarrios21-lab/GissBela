-- Reporte de ventas: cuanto se vendio, cuanto costo y cuanto se gano.
--
-- 1) Cada linea de venta guarda el costo de compra del producto en el momento
--    de vender (si despues cambia el precio de compra, el reporte no cambia).
-- 2) public.reporte_ventas(): totales de hoy, ultimos 7 dias, este mes y total,
--    mas productos mas vendidos y ventas por dia. Hora de Paraguay.

alter table public.venta_items
  add column costo_unitario bigint not null default 0 check (costo_unitario >= 0);

comment on column public.venta_items.costo_unitario is
  'Precio de compra del producto al registrar la venta (Gs.)';

-- Ventas ya registradas: se usa el precio de compra actual del producto
update public.venta_items i
set costo_unitario = p.precio_compra
from public.productos p
where p.id = i.producto_id and i.costo_unitario = 0;

-- registrar_venta guarda el costo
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
    venta_id, producto_id, tono_id, descripcion, cantidad, precio_unitario, stock_descontado, costo_unitario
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
         least(i.cantidad, case when t.id is null then p.stock else t.stock end),
         -- Costo de compra en el momento de la venta (para calcular la ganancia)
         p.precio_compra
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

-- ---------------------------------------------------------------------------
-- Reporte. SECURITY INVOKER: las politicas RLS ya limitan ventas a admins;
-- ademas se exige admin explicitamente para dar un error claro.
create or replace function public.reporte_ventas()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Asuncion')::date;
  v_resultado jsonb;
begin
  if not (select private.es_admin()) then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;

  with ventas as (
    -- Ventas finalizadas, con su fecha en hora de Paraguay
    select v.id, v.descuento, v.costo_envio, v.subtotal,
           (v.creado_en at time zone 'America/Asuncion')::date as dia
    from public.ventas v
    where v.estado = 'finalizada'
  ),
  costos as (
    select i.venta_id,
           sum(i.cantidad * i.costo_unitario) as costo,
           sum(i.cantidad) as unidades
    from public.venta_items i
    join ventas v on v.id = i.venta_id
    group by i.venta_id
  ),
  por_venta as (
    -- vendido = productos - descuento (el envio se informa aparte)
    select v.id, v.dia,
           v.subtotal - v.descuento as vendido,
           v.costo_envio as envio,
           coalesce(c.costo, 0) as costo,
           coalesce(c.unidades, 0) as unidades
    from ventas v
    left join costos c on c.venta_id = v.id
  ),
  periodos(clave, desde) as (
    values ('hoy', v_hoy),
           ('semana', v_hoy - 6),
           ('mes', date_trunc('month', v_hoy)::date),
           ('total', '-infinity'::date)
  ),
  resumen as (
    select pe.clave,
           jsonb_build_object(
             'ventas', count(pv.id),
             'unidades', coalesce(sum(pv.unidades), 0),
             'vendido', coalesce(sum(pv.vendido), 0),
             'costo', coalesce(sum(pv.costo), 0),
             'ganancia', coalesce(sum(pv.vendido - pv.costo), 0),
             'envios', coalesce(sum(pv.envio), 0),
             'top', coalesce((
               select jsonb_agg(t order by t.vendido desc)
               from (
                 select coalesce(p.nombre, min(i.descripcion)) as nombre,
                        sum(i.cantidad) as unidades,
                        sum(i.cantidad * i.precio_unitario) as vendido,
                        sum(i.cantidad * (i.precio_unitario - i.costo_unitario)) as ganancia
                 from public.venta_items i
                 join ventas v on v.id = i.venta_id and v.dia >= pe.desde
                 left join public.productos p on p.id = i.producto_id
                 group by i.producto_id, p.nombre
                 order by vendido desc
                 limit 5
               ) t
             ), '[]'::jsonb)
           ) as datos
    from periodos pe
    left join por_venta pv on pv.dia >= pe.desde
    group by pe.clave, pe.desde
  ),
  dias as (
    -- Ultimos 30 dias, incluidos los dias sin ventas
    select d::date as dia,
           count(pv.id) as ventas,
           coalesce(sum(pv.vendido), 0) as vendido,
           coalesce(sum(pv.vendido - pv.costo), 0) as ganancia
    from generate_series(v_hoy - 29, v_hoy, interval '1 day') d
    left join por_venta pv on pv.dia = d::date
    group by d
  )
  select jsonb_build_object(
           'hoy', v_hoy,
           'periodos', (select jsonb_object_agg(clave, datos) from resumen),
           'dias', (select jsonb_agg(jsonb_build_object(
                      'dia', dia, 'ventas', ventas, 'vendido', vendido, 'ganancia', ganancia
                    ) order by dia) from dias)
         )
  into v_resultado;

  return v_resultado;
end;
$$;

revoke execute on function public.reporte_ventas() from public, anon;
grant execute on function public.reporte_ventas() to authenticated;
