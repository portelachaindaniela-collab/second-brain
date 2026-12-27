-- Investigador de campañas: cada lunes busca campañas de publicidad y marketing para analizar y las deja en la
-- pantalla Campañas. Al llevar una al calendario, lo que hicieron pasa a la Ficha (grupo «Campañas») con su fuente,
-- así el Redactor puede usar esos hechos sin inventar nada.
create table public.up_campanas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  marca text not null,
  campana text not null,
  que_hicieron text not null,
  por_que text,
  idea text not null,
  fuente_url text not null,
  fuente_titulo text,
  estado text not null default 'nueva' check (estado in ('nueva', 'usada', 'descartada')),
  calendario_id uuid references public.up_calendario (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (owner_id, fuente_url)
);
create index up_campanas_owner_idx on public.up_campanas (owner_id, created_at desc);
alter table public.up_campanas enable row level security;
create policy up_campanas_lee on public.up_campanas for select to authenticated using (owner_id = auth.uid());
create policy up_campanas_edita on public.up_campanas for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy up_campanas_borra on public.up_campanas for delete to authenticated using (owner_id = auth.uid());

alter table public.up_ficha_datos drop constraint up_ficha_datos_grupo_check;
alter table public.up_ficha_datos add constraint up_ficha_datos_grupo_check
  check (grupo in ('ReporTV', 'San Luis FC', 'AFA', 'DeporTV', 'Colegiales', 'Proyectos', 'Campañas'));

-- Los lunes a las 08:23 de Buenos Aires.
select cron.schedule('up-campanas', '23 11 * * 1', $c$select net.http_post(url := 'https://itultpcdafpxpgtblgfb.supabase.co/functions/v1/up-campanas', headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_jK_ebdVy29E9sKQA4sd3Qw_X4YJJ4Qu', 'x-trabajador-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'trabajadores_secreto')), timeout_milliseconds := 150000);$c$);
