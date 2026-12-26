-- Datos del negocio que se muestran en el catalogo publico y en el comprobante.
-- Una sola fila (id = true). Todo su contenido es publico: el catalogo lo lee sin sesion.
-- Solo los administradores pueden modificarla; nadie puede crear ni borrar filas.

create table public.configuracion (
  id             boolean primary key default true constraint configuracion_una_fila check (id),
  whatsapp       text constraint configuracion_whatsapp_largo check (char_length(whatsapp) <= 30),
  instagram      text constraint configuracion_instagram_largo check (char_length(instagram) <= 60),
  direccion      text constraint configuracion_direccion_largo check (char_length(direccion) <= 200),
  lema           text constraint configuracion_lema_largo check (char_length(lema) <= 160),
  actualizado_en timestamptz not null default now()
);

comment on table public.configuracion is 'Datos publicos del negocio para el catalogo y el comprobante (una sola fila).';

insert into public.configuracion (id, lema)
values (true, 'Belleza y cuidado personal, al mejor precio.');

create trigger configuracion_actualizado_en
  before update on public.configuracion
  for each row execute function private.tocar_actualizado_en();

alter table public.configuracion enable row level security;

revoke all on public.configuracion from public, anon, authenticated;
grant select on public.configuracion to anon, authenticated;
grant update (whatsapp, instagram, direccion, lema) on public.configuracion to authenticated;
grant all on public.configuracion to service_role;

create policy "configuracion: todos leen"
  on public.configuracion for select to anon, authenticated
  using (true);

create policy "configuracion: admins editan"
  on public.configuracion for update to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));
