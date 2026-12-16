-- Clientes (UP): negocios encontrados en Google Maps para ofrecerles servicios de marketing. Los carga la función
-- up-clientes con la sesión de la dueña; ella los mueve de estado y edita el mail antes de mandarlo.
create table if not exists public.up_clientes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_id text not null,
  rubro text not null,
  ciudad text not null,
  nombre text not null,
  direccion text,
  telefono text,
  web text,
  maps_url text,
  nota numeric(2, 1),
  resenas integer not null default 0,
  emails text[] not null default '{}',
  redes jsonb not null default '{}'::jsonb,
  faltas jsonb not null default '[]'::jsonb,
  puntaje integer not null default 0,
  estado text not null default 'nuevo' check (estado in ('nuevo', 'contactado', 'respondio', 'cliente', 'descartado')),
  asunto text check (length(asunto) <= 200),
  mensaje text check (length(mensaje) <= 5000),
  notas text check (length(notas) <= 2000),
  contactado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, place_id)
);
create index if not exists up_clientes_busqueda on public.up_clientes (owner_id, estado, puntaje desc);

alter table public.up_clientes enable row level security;
drop policy if exists "dueña lee sus clientes" on public.up_clientes;
drop policy if exists "dueña crea sus clientes" on public.up_clientes;
drop policy if exists "dueña edita sus clientes" on public.up_clientes;
drop policy if exists "dueña borra sus clientes" on public.up_clientes;
create policy "dueña lee sus clientes" on public.up_clientes for select to authenticated using (owner_id = auth.uid());
create policy "dueña crea sus clientes" on public.up_clientes for insert to authenticated with check (owner_id = auth.uid());
create policy "dueña edita sus clientes" on public.up_clientes for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "dueña borra sus clientes" on public.up_clientes for delete to authenticated using (owner_id = auth.uid());
