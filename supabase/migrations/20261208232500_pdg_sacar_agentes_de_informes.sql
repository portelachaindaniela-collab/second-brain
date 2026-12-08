-- PDG: se sacan los agentes de marketing que solo escribían informes o tenían que contactar gente (no entregaban nada
-- listo para usar). Quedan copiados en pdg_agentes_retirados (con sus instrucciones) por si se quieren volver a sumar.
create table if not exists public.pdg_agentes_retirados as table public.pdg_agentes with no data;
alter table public.pdg_agentes_retirados add column if not exists retirado_at timestamptz not null default now();
alter table public.pdg_agentes_retirados enable row level security;
drop policy if exists pdg_agentes_retirados_duena on public.pdg_agentes_retirados;
create policy pdg_agentes_retirados_duena on public.pdg_agentes_retirados for select using (owner_id = auth.uid());

with fuera(clave) as (values ('competitions'),('pricing'),('seo-audit'),('ai-seo'),('site-architecture'),('programmatic-seo'),('schema'),
  ('keyword-research'),('directory-submissions'),('community-marketing'),('influencer-marketing'),('lead-magnets'),('free-tools'),('ads'),
  ('co-marketing'),('cro'),('ab-testing'),('analytics'),('marketing-council'),('launch'),('public-relations'),('referrals'),('aso'),('revops')),
copiados as (
  insert into public.pdg_agentes_retirados (id, owner_id, clave, nombre, rol, instrucciones, orden)
  select a.id, a.owner_id, a.clave, a.nombre, a.rol, a.instrucciones, a.orden from public.pdg_agentes a where a.clave in (select clave from fuera)
  returning id
)
delete from public.pdg_agentes where id in (select id from copiados);
