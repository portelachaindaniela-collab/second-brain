-- Equipo de marketing de PDG (29 agentes): la clave deja de ser una lista fija y pasa a ser un nombre corto válido.
-- La app los carga sola la próxima vez que se abre PDG (asegurarSemilla).
alter table public.pdg_agentes drop constraint pdg_agentes_clave_check;
alter table public.pdg_agentes add constraint pdg_agentes_clave_check check (clave ~ '^[a-z0-9-]{2,40}$');
