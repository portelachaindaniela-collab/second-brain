-- «Ideas» de UP: el plan de acción de cada proyecto, una fila por proyecto y otra para la receta general.
-- Cada texto lleva un punto por renglón y Daniela lo edita desde la app.
create table public.up_planes (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proyecto text not null check (proyecto in ('pdg', 'odba', 'radar', 'receta')),
  piezas text not null default '', -- «17 portadas: sin publicar»
  pasos text not null default '',
  reglas text not null default '',
  sigue text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, proyecto)
);
alter table public.up_planes enable row level security;
create policy "dueña lee sus planes" on public.up_planes for select to authenticated using (owner_id = auth.uid());
create policy "dueña crea sus planes" on public.up_planes for insert to authenticated with check (owner_id = auth.uid());
create policy "dueña edita sus planes" on public.up_planes for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create trigger up_planes_updated_at before update on public.up_planes
  for each row execute function public.tocar_updated_at();

-- De qué proyecto es cada salida, para contar sola las publicaciones. Vacío = no se cuenta en ninguno.
alter table public.up_salidas add column proyecto text check (proyecto in ('pdg', 'odba', 'radar'));
