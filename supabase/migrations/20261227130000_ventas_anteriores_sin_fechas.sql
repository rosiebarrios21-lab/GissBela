-- Ventas anteriores sin rango de fechas.
--
-- El saldo inicial es un total sin periodo: solo se suma al reporte "Total"
-- (sin filtros). No entra en Hoy, 7 dias, Este mes ni en las fechas elegidas.

alter table public.ventas_anteriores drop constraint ventas_anteriores_fechas;
alter table public.ventas_anteriores drop column desde;
alter table public.ventas_anteriores drop column hasta;

update public.ventas_anteriores
set descripcion = 'Ventas anteriores a la app'
where descripcion = 'Ventas registradas en myne antes de usar la app';

create or replace function public.reporte_ventas(
  p_desde date default null,
  p_hasta date default null,
  p_metodo_pago text default null,
  p_tipo_precio text default null,
  p_entrega text default null,      -- 'envio' | 'local'
  p_marca_id bigint default null,
  p_categoria text default null      -- valor de categoria o 'ninguna'
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Asuncion')::date;
  v_por_producto boolean := p_marca_id is not null or p_categoria is not null;
  v_rango boolean := p_desde is not null or p_hasta is not null;
  -- Las ventas anteriores son totales: con cualquier filtro no se pueden contar
  v_con_filtros boolean := v_por_producto or p_metodo_pago is not null
                           or p_tipo_precio is not null or p_entrega is not null;
  v_dias_desde date;
  v_dias_hasta date;
  v_resultado jsonb;
begin
  if not (select private.es_admin()) then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  if p_desde is not null and p_hasta is not null and p_desde > p_hasta then
    raise exception 'La fecha "desde" es posterior a "hasta"' using errcode = '22023';
  end if;
  if p_entrega is not null and p_entrega not in ('envio', 'local') then
    raise exception 'Entrega invalida' using errcode = '22023';
  end if;

  -- Grafico por dia: el rango elegido (hasta 366 dias) o los ultimos 30
  if v_rango then
    v_dias_hasta := least(coalesce(p_hasta, v_hoy), v_hoy);
    v_dias_desde := greatest(coalesce(p_desde, v_dias_hasta - 29), v_dias_hasta - 365);
  else
    v_dias_hasta := v_hoy;
    v_dias_desde := v_hoy - 29;
  end if;

  with ventas as (
    select v.id, v.descuento, v.costo_envio, v.subtotal,
           (v.creado_en at time zone 'America/Asuncion')::date as dia
    from public.ventas v
    where v.estado = 'finalizada'
      and (p_metodo_pago is null or v.metodo_pago = p_metodo_pago)
      and (p_tipo_precio is null or v.tipo_precio = p_tipo_precio)
      and (p_entrega is null or v.con_envio = (p_entrega = 'envio'))
  ),
  items as (
    -- Lineas que entran en el reporte
    select i.venta_id, i.producto_id, i.descripcion, i.cantidad,
           i.cantidad * i.precio_unitario as importe,
           i.cantidad * i.costo_unitario as costo,
           v.dia
    from public.venta_items i
    join ventas v on v.id = i.venta_id
    left join public.productos p on p.id = i.producto_id
    where (p_marca_id is null or p.marca_id = p_marca_id)
      and (p_categoria is null
           or (p_categoria = 'ninguna' and p.id is not null and p.categoria is null)
           or p.categoria = p_categoria)
  ),
  por_venta as (
    select v.id, v.dia,
           -- descuento proporcional a las lineas incluidas (todas, si no hay filtro de producto)
           sum(i.importe) - round(v.descuento * sum(i.importe)::numeric / nullif(v.subtotal, 0))::bigint as vendido,
           case when v_por_producto then 0 else v.costo_envio end as envio,
           sum(i.costo) as costo,
           sum(i.cantidad) as unidades
    from ventas v
    join items i on i.venta_id = v.id
    group by v.id, v.dia, v.descuento, v.subtotal, v.costo_envio
  ),
  periodos(clave, desde, hasta) as (
    select * from (values
      ('hoy', v_hoy, v_hoy),
      ('semana', v_hoy - 6, v_hoy),
      ('mes', date_trunc('month', v_hoy)::date, v_hoy),
      ('total', '-infinity'::date, 'infinity'::date)
    ) f
    union all
    select 'rango', coalesce(p_desde, '-infinity'::date), coalesce(p_hasta, 'infinity'::date)
    where v_rango
  ),
  de_la_app as (
    select pe.clave, pe.desde, pe.hasta,
           count(pv.id) as ventas,
           coalesce(sum(pv.unidades), 0) as unidades,
           coalesce(sum(pv.vendido), 0) as vendido,
           coalesce(sum(pv.costo), 0) as costo,
           coalesce(sum(pv.envio), 0) as envios
    from periodos pe
    left join por_venta pv on pv.dia between pe.desde and pe.hasta
    group by pe.clave, pe.desde, pe.hasta
  ),
  anteriores as (
    -- Sin fechas: solo en "Total", y sin filtros
    select pe.clave,
           coalesce(sum(a.ventas), 0) as ventas,
           coalesce(sum(a.vendido), 0) as vendido,
           coalesce(sum(a.costo), 0) as costo
    from periodos pe
    left join public.ventas_anteriores a
      on pe.clave = 'total' and not v_con_filtros
    group by pe.clave
  ),
  resumen as (
    select d.clave,
           jsonb_build_object(
             'ventas', d.ventas + an.ventas,
             'unidades', d.unidades,
             'vendido', d.vendido + an.vendido,
             'costo', d.costo + an.costo,
             'ganancia', (d.vendido - d.costo) + (an.vendido - an.costo),
             'envios', d.envios,
             'anteriores', jsonb_build_object(
               'ventas', an.ventas,
               'vendido', an.vendido,
               'ganancia', an.vendido - an.costo
             ),
             'top', coalesce((
               select jsonb_agg(t order by t.vendido desc)
               from (
                 select coalesce(p.nombre, min(i.descripcion)) as nombre,
                        sum(i.cantidad) as unidades,
                        sum(i.importe) as vendido,
                        sum(i.importe - i.costo) as ganancia
                 from items i
                 left join public.productos p on p.id = i.producto_id
                 where i.dia between d.desde and d.hasta
                 group by i.producto_id, p.nombre
                 order by vendido desc
                 limit 5
               ) t
             ), '[]'::jsonb)
           ) as datos
    from de_la_app d
    join anteriores an on an.clave = d.clave
  ),
  dias as (
    select d::date as dia,
           count(pv.id) as ventas,
           coalesce(sum(pv.vendido), 0) as vendido,
           coalesce(sum(pv.vendido - pv.costo), 0) as ganancia
    from generate_series(v_dias_desde, v_dias_hasta, interval '1 day') d
    left join por_venta pv on pv.dia = d::date
    group by d
  )
  select jsonb_build_object(
           'hoy', v_hoy,
           'por_producto', v_por_producto,
           'periodos', (select jsonb_object_agg(clave, datos) from resumen),
           'dias', coalesce((select jsonb_agg(jsonb_build_object(
                      'dia', dia, 'ventas', ventas, 'vendido', vendido, 'ganancia', ganancia
                    ) order by dia) from dias), '[]'::jsonb),
           -- Saldos cargados (para explicarlos en la pantalla)
           'anteriores', coalesce((select jsonb_agg(jsonb_build_object(
                      'descripcion', a.descripcion, 'ventas', a.ventas,
                      'vendido', a.vendido, 'ganancia', a.vendido - a.costo
                    ) order by a.id) from public.ventas_anteriores a), '[]'::jsonb)
         )
  into v_resultado;

  return v_resultado;
end;
$$;

revoke execute on function public.reporte_ventas(date, date, text, text, text, bigint, text) from public, anon;
grant execute on function public.reporte_ventas(date, date, text, text, text, bigint, text) to authenticated;
