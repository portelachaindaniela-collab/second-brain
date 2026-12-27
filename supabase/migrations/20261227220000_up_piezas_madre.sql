-- Piezas de UP: de un material (un PDF, un texto o un link) salen piezas madre, y de cada una sus variantes por red.
-- El editor (Edge Function up-editor) lee el material y propone las piezas; si el material es de un proyecto con base
-- (por ahora PDG), los datos se chequean contra esa base. Las variantes aprobadas pasan al calendario como piezas comunes.

create table public.up_materiales (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null,
  tipo text not null check (tipo in ('pdf', 'texto', 'link')),
  proyecto text check (proyecto in ('pdg', 'odba', 'radar')),
  origen text not null,
  paginas integer,
  estado text not null default 'leyendo' check (estado in ('leyendo', 'listo', 'error')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.up_piezas_madre (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  material_id uuid not null references public.up_materiales (id) on delete cascade,
  orden integer not null,
  titulo text not null,
  pilar text not null check (pilar in ('deportes', 'ia', 'automatizacion', 'proyectos')),
  fuente text,
  dato text,
  dato_detalle text,
  resumen text,
  chequeo text,
  elegida boolean not null default false,
  estado text not null default 'propuesta' check (estado in ('propuesta', 'armando', 'lista', 'error')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.up_variantes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pieza_madre_id uuid not null references public.up_piezas_madre (id) on delete cascade,
  red text not null check (red in ('x', 'video', 'instagram', 'linkedin', 'web', 'otra')),
  nombre text not null default '',
  texto text not null,
  contenido jsonb,
  alertas text[] not null default '{}',
  estado text not null default 'borrador' check (estado in ('borrador', 'aprobada', 'enviada')),
  calendario_id uuid references public.up_calendario (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pieza_madre_id, red, nombre)
);

create index up_materiales_owner_idx on public.up_materiales (owner_id, created_at desc);
create index up_piezas_madre_material_idx on public.up_piezas_madre (material_id, orden);
create index up_variantes_pieza_idx on public.up_variantes (pieza_madre_id);

alter table public.up_materiales enable row level security;
alter table public.up_piezas_madre enable row level security;
alter table public.up_variantes enable row level security;

create policy "dueña lee sus materiales" on public.up_materiales for select to authenticated using (owner_id = auth.uid());
create policy "dueña crea sus materiales" on public.up_materiales for insert to authenticated with check (owner_id = auth.uid());
create policy "dueña edita sus materiales" on public.up_materiales for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "dueña borra sus materiales" on public.up_materiales for delete to authenticated using (owner_id = auth.uid());

create policy "dueña lee sus piezas madre" on public.up_piezas_madre for select to authenticated using (owner_id = auth.uid());
create policy "dueña crea sus piezas madre" on public.up_piezas_madre for insert to authenticated with check (owner_id = auth.uid());
create policy "dueña edita sus piezas madre" on public.up_piezas_madre for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "dueña borra sus piezas madre" on public.up_piezas_madre for delete to authenticated using (owner_id = auth.uid());

create policy "dueña lee sus variantes" on public.up_variantes for select to authenticated using (owner_id = auth.uid());
create policy "dueña crea sus variantes" on public.up_variantes for insert to authenticated with check (owner_id = auth.uid());
create policy "dueña edita sus variantes" on public.up_variantes for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "dueña borra sus variantes" on public.up_variantes for delete to authenticated using (owner_id = auth.uid());

create trigger up_materiales_updated_at before update on public.up_materiales
  for each row execute function public.tocar_updated_at();
create trigger up_piezas_madre_updated_at before update on public.up_piezas_madre
  for each row execute function public.tocar_updated_at();
create trigger up_variantes_updated_at before update on public.up_variantes
  for each row execute function public.tocar_updated_at();

-- Los PDF y textos subidos, privados, en una carpeta por dueña (hasta 50 MB cada uno).
insert into storage.buckets (id, name, public, file_size_limit) values ('up-materiales', 'up-materiales', false, 52428800);
create policy "dueña lee sus materiales de UP" on storage.objects for select to authenticated
  using (bucket_id = 'up-materiales' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "dueña sube sus materiales de UP" on storage.objects for insert to authenticated
  with check (bucket_id = 'up-materiales' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "dueña borra sus materiales de UP" on storage.objects for delete to authenticated
  using (bucket_id = 'up-materiales' and (storage.foldername(name))[1] = (select auth.uid())::text);
