-- Escribir como libro: los capítulos y en qué capítulo va cada escrito. Los escritos siguen en docs, sin cambios.
create table public.libro_capitulos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null check (length(titulo) between 1 and 120),
  orden integer not null default 0,
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);

-- Un escrito sin fila acá está suelto. Si se borra el capítulo, sus escritos vuelven a quedar sueltos.
create table public.libro_lugares (
  doc_id uuid primary key references public.docs (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  capitulo_id uuid not null,
  orden integer not null default 0,
  foreign key (owner_id, capitulo_id) references public.libro_capitulos (owner_id, id) on delete cascade
);
create index libro_lugares_capitulo_idx on public.libro_lugares (owner_id, capitulo_id);

alter table public.libro_capitulos enable row level security;
alter table public.libro_lugares enable row level security;
create policy "propios" on public.libro_capitulos for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "propios" on public.libro_lugares for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
