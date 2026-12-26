-- Categoria de cada producto (para filtrar el catalogo por necesidad).
-- Texto con lista cerrada (mas facil de ampliar que un enum). Opcional.

alter table public.productos
  add column categoria text
    constraint productos_categoria_valida check (
      categoria in ('labios', 'ojos', 'rostro', 'skincare', 'solar', 'cabello', 'cuerpo', 'accesorios')
    );

comment on column public.productos.categoria is
  'labios | ojos | rostro (maquillaje) | skincare | solar | cabello | cuerpo | accesorios';

create index productos_categoria_idx on public.productos (categoria);

-- El catalogo publico tambien la lee
grant select (categoria) on public.productos to anon;
