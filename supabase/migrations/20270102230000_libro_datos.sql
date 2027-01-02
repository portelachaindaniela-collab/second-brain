-- Lo que lleva el libro además de los textos: título, autoría, dedicatoria, contratapa y tamaño de hoja. Uno por cuenta.
create table public.libro_datos (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null default '' check (length(titulo) <= 200),
  subtitulo text not null default '' check (length(subtitulo) <= 300),
  autoria text not null default '' check (length(autoria) <= 200),
  dedicatoria text not null default '' check (length(dedicatoria) <= 2000),
  contratapa text not null default '' check (length(contratapa) <= 3000),
  isbn text not null default '' check (length(isbn) <= 40),
  formato text not null default 'a5',
  lomo_mm numeric check (lomo_mm between 0 and 100),
  updated_at timestamptz not null default now()
);
alter table public.libro_datos enable row level security;
create policy "propios" on public.libro_datos for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
