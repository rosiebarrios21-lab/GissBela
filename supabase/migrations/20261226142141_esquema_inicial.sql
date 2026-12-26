-- =====================================================================
-- GissBela: esquema inicial
-- Marcas, productos, administradores y bucket de fotos.
-- Regla de acceso: solo los usuarios listados en public.administradores
-- pueden leer o modificar datos. Nadie anonimo accede a nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Esquema privado (no expuesto por la Data API) para funciones internas
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------
-- Administradores
-- ---------------------------------------------------------------------
create table public.administradores (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now()
);

comment on table public.administradores is
  'Usuarios habilitados para usar el panel. Se cargan con scripts/crear-admin.mjs.';

alter table public.administradores enable row level security;

-- Cada usuario solo puede ver su propia fila (para saber si es admin).
-- No hay politicas de insert/update/delete: solo la clave secreta las gestiona.
create policy "administradores: ver la propia fila"
  on public.administradores for select
  to authenticated
  using (user_id = (select auth.uid()));

-- SECURITY INVOKER: respeta RLS. Devuelve true si quien llama es admin.
create function private.es_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.administradores a
    where a.user_id = (select auth.uid())
  );
$$;

revoke execute on function private.es_admin() from public, anon;
grant execute on function private.es_admin() to authenticated;

-- ---------------------------------------------------------------------
-- Trigger generico para actualizado_en
-- ---------------------------------------------------------------------
create function private.tocar_actualizado_en()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

revoke execute on function private.tocar_actualizado_en() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Marcas
-- ---------------------------------------------------------------------
create table public.marcas (
  id             bigint generated always as identity primary key,
  nombre         text not null
                 constraint marcas_nombre_largo check (char_length(btrim(nombre)) between 1 and 100),
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

-- Nombre unico sin distinguir mayusculas ni espacios de los extremos.
create unique index marcas_nombre_unico on public.marcas (lower(btrim(nombre)));

create trigger marcas_actualizado_en
  before update on public.marcas
  for each row execute function private.tocar_actualizado_en();

-- ---------------------------------------------------------------------
-- Productos (precios enteros en guaranies)
-- ---------------------------------------------------------------------
create table public.productos (
  id               bigint generated always as identity primary key,
  nombre           text not null
                   constraint productos_nombre_largo check (char_length(btrim(nombre)) between 1 and 200),
  descripcion      text
                   constraint productos_descripcion_largo check (char_length(descripcion) <= 5000),
  marca_id         bigint not null references public.marcas (id) on delete restrict,
  precio_compra    bigint not null constraint productos_precio_compra_positivo    check (precio_compra >= 0),
  precio_minorista bigint not null constraint productos_precio_minorista_positivo check (precio_minorista >= 0),
  precio_mayorista bigint not null constraint productos_precio_mayorista_positivo check (precio_mayorista >= 0),
  stock            integer not null default 0 constraint productos_stock_positivo check (stock >= 0),
  foto_path        text,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);

comment on column public.productos.foto_path is
  'Ruta del archivo dentro del bucket productos (ej: 12/abc.webp).';

create index productos_marca_id_idx on public.productos (marca_id);
create index productos_creado_en_idx on public.productos (creado_en desc);

create trigger productos_actualizado_en
  before update on public.productos
  for each row execute function private.tocar_actualizado_en();

-- ---------------------------------------------------------------------
-- RLS de marcas y productos: solo administradores
-- (UPDATE necesita tambien la politica de SELECT, que ya existe)
-- ---------------------------------------------------------------------
alter table public.marcas    enable row level security;
alter table public.productos enable row level security;

create policy "marcas: admins leen"       on public.marcas for select to authenticated using ((select private.es_admin()));
create policy "marcas: admins crean"      on public.marcas for insert to authenticated with check ((select private.es_admin()));
create policy "marcas: admins editan"     on public.marcas for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()));
create policy "marcas: admins borran"     on public.marcas for delete to authenticated using ((select private.es_admin()));

create policy "productos: admins leen"    on public.productos for select to authenticated using ((select private.es_admin()));
create policy "productos: admins crean"   on public.productos for insert to authenticated with check ((select private.es_admin()));
create policy "productos: admins editan"  on public.productos for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()));
create policy "productos: admins borran"  on public.productos for delete to authenticated using ((select private.es_admin()));

-- ---------------------------------------------------------------------
-- Permisos de tabla (independientes de RLS): minimo necesario
-- ---------------------------------------------------------------------
revoke all on public.administradores, public.marcas, public.productos from public, anon, authenticated;

grant select on public.administradores to authenticated;
grant select, insert, update, delete on public.marcas, public.productos to authenticated;

-- ---------------------------------------------------------------------
-- Storage: bucket de fotos de productos
-- Publico para lectura por URL; solo admins suben, reemplazan o borran.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'productos',
  'productos',
  true,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- Upsert necesita SELECT + INSERT + UPDATE.
create policy "fotos productos: admins leen"
  on storage.objects for select to authenticated
  using (bucket_id = 'productos' and (select private.es_admin()));

create policy "fotos productos: admins suben"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'productos' and (select private.es_admin()));

create policy "fotos productos: admins reemplazan"
  on storage.objects for update to authenticated
  using (bucket_id = 'productos' and (select private.es_admin()))
  with check (bucket_id = 'productos' and (select private.es_admin()));

create policy "fotos productos: admins borran"
  on storage.objects for delete to authenticated
  using (bucket_id = 'productos' and (select private.es_admin()));
