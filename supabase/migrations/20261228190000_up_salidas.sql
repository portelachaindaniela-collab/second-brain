-- UP simple: lo que sale cada día, una fila por red de cada pieza. Es lo que muestra la pantalla «Hoy».
-- Las del mismo día con el mismo título son una sola pieza. No toca up_calendario ni up_piezas, que quedan guardadas.
create table public.up_salidas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fecha date not null,
  titulo text not null,
  red text not null check (red in ('x', 'video', 'instagram', 'linkedin', 'web', 'otra')),
  nombre text not null default '',
  texto text not null default '',
  archivos jsonb not null default '[]' check (jsonb_typeof(archivos) = 'array'), -- [{ ruta, nombre, tipo }], en el bucket up-adjuntos
  portada text, -- ruta de la tapa, en el mismo bucket
  url_publicada text,
  publicada_at timestamptz,
  variante_id uuid unique references public.up_variantes (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index up_salidas_fecha_idx on public.up_salidas (owner_id, fecha);

alter table public.up_salidas enable row level security;
create policy "dueña lee sus salidas" on public.up_salidas for select to authenticated using (owner_id = auth.uid());
create policy "dueña crea sus salidas" on public.up_salidas for insert to authenticated with check (owner_id = auth.uid());
create policy "dueña edita sus salidas" on public.up_salidas for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "dueña borra sus salidas" on public.up_salidas for delete to authenticated using (owner_id = auth.uid());
create trigger up_salidas_updated_at before update on public.up_salidas
  for each row execute function public.tocar_updated_at();

-- La tapa de cada pieza que todavía no tiene día, para «Qué viene».
alter table public.up_piezas_madre add column portada text;

-- Permisos de un solo uso para subir un archivo a up-adjuntos (los usa la función up-cargar). Se guarda la huella del
-- permiso, nunca el permiso. Sin políticas: desde la app nadie los lee ni los crea.
create table public.up_permisos_carga (
  huella text primary key,
  ruta text not null,
  vence timestamptz not null default now() + interval '15 minutes',
  usado_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.up_permisos_carga enable row level security;
revoke all on public.up_permisos_carga from anon, authenticated;
