-- Memoria de lo que ya se le avisó a Daniela por notificación, para no repetirle lo mismo.
-- La escriben las funciones (con la clave de servicio); la dueña solo la lee y puede borrar.
create table public.avisos_enviados (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  origen text not null check (origen in ('resumen_diario', 'agenda_valentina')),
  titulo text not null check (length(titulo) <= 200),
  texto text not null check (length(texto) <= 4000),
  huella text check (length(huella) <= 2000),
  enviado timestamptz not null default now()
);
create index avisos_enviados_owner_idx on public.avisos_enviados (owner_id, origen, enviado desc);
alter table public.avisos_enviados enable row level security;
create policy "avisos enviados ver" on public.avisos_enviados for select to authenticated using (owner_id = (select auth.uid()));
create policy "avisos enviados borrar" on public.avisos_enviados for delete to authenticated using (owner_id = (select auth.uid()));
