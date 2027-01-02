-- Aprendizaje: las cuentas de X que sigue Daniela, los posts que carga a mano y el resumen de cada semana.
create table public.aprendizaje_cuentas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  handle text not null check (handle ~ '^[A-Za-z0-9_]{1,15}$'),
  nota text check (length(nota) <= 300),
  created_at timestamptz not null default now(),
  unique (owner_id, id)
);
create unique index aprendizaje_cuentas_handle_idx on public.aprendizaje_cuentas (owner_id, lower(handle));

-- semana: el lunes de esa semana. ideas: [{ texto, handle, url }]; preguntas: [texto].
create table public.aprendizaje_resumenes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  semana date not null,
  ideas jsonb not null,
  preguntas jsonb not null,
  created_at timestamptz not null default now(),
  unique (owner_id, semana)
);

-- resumen_id vacío: todavía no entró en ningún resumen.
create table public.aprendizaje_posts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cuenta_id uuid not null,
  url text check (url ~ '^https://x\.com/' and length(url) <= 200),
  texto text not null check (length(texto) between 1 and 20000),
  resumen_id uuid references public.aprendizaje_resumenes (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (owner_id, cuenta_id) references public.aprendizaje_cuentas (owner_id, id) on delete cascade,
  unique (owner_id, url)
);
create index aprendizaje_posts_cuenta_idx on public.aprendizaje_posts (owner_id, cuenta_id);
create index aprendizaje_posts_resumen_idx on public.aprendizaje_posts (resumen_id);

alter table public.aprendizaje_cuentas enable row level security;
alter table public.aprendizaje_resumenes enable row level security;
alter table public.aprendizaje_posts enable row level security;
create policy "propias" on public.aprendizaje_cuentas for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "propias" on public.aprendizaje_posts for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
-- Los resúmenes los escribe solo la función.
create policy "propios ver" on public.aprendizaje_resumenes for select to authenticated using (owner_id = (select auth.uid()));

insert into public.aprendizaje_cuentas (owner_id, handle)
select d.owner_id, h from (select owner_id from public.trabajadores limit 1) d, unnest(array['santtiagom_', 'alvarombt']) h;

-- El alta programa el cron sola (trigger de trabajadores). Domingos 13:00 UTC = 10:00 de Argentina.
insert into public.trabajadores (clave, funcion, nombre, descripcion, tipo, activo, frecuencia, minutos_trabado, color, parametros) values
('aprendizaje', 'aprendizaje', 'Aprendizaje',
 'Los domingos a las 10 arma el resumen de la semana con los posts de X que cargaste: las 5 ideas más importantes y 3 preguntas para repasar.',
 'cliente_api', true, '0 13 * * 0', 5, 'menta', '{}'::jsonb);
