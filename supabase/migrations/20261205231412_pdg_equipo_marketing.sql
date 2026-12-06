alter table public.pdg_agentes drop constraint pdg_agentes_clave_check;
alter table public.pdg_agentes add constraint pdg_agentes_clave_check check (clave ~ '^[a-z0-9-]{2,40}$');
