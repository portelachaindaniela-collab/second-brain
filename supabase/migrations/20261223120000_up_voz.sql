-- Tu guía de voz: cómo hablás, qué no decís y posts tuyos de ejemplo. El Redactor la usa en cada pieza.
create table public.up_voz (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  como_hablo text not null default '',
  no_digo text not null default '',
  ejemplos text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.up_voz enable row level security;
create policy up_voz_lee on public.up_voz for select to authenticated using (owner_id = auth.uid());
create policy up_voz_crea on public.up_voz for insert to authenticated with check (owner_id = auth.uid());
create policy up_voz_edita on public.up_voz for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
