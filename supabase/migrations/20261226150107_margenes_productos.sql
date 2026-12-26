-- Margenes calculados por la base (siempre al dia, ordenables y filtrables).
-- margen_* = ganancia en guaranies sobre el precio de compra.
-- margen_minorista_pct = ganancia minorista como % del precio de compra (null si la compra es 0).

alter table public.productos
  add column margen_minorista bigint
    generated always as (precio_minorista - precio_compra) stored,
  add column margen_mayorista bigint
    generated always as (precio_mayorista - precio_compra) stored,
  add column margen_minorista_pct numeric(10, 1)
    generated always as (
      case
        when precio_compra > 0
          then round((precio_minorista - precio_compra)::numeric * 100 / precio_compra, 1)
      end
    ) stored;

comment on column public.productos.margen_minorista_pct is
  'Ganancia minorista sobre el costo, en %. Null si precio_compra = 0.';

-- Los permisos de columna heredan los de la tabla (authenticated y service_role ya tienen select).
