-- Los agentes de marketing de PDG tienen claves con guion y números (pdg:seo-audit, pdg:ab-testing): los ids de la
-- Oficina los aceptan.
alter table public.oficina_solicitudes drop constraint oficina_solicitudes_agente_check,
  add constraint oficina_solicitudes_agente_check check (agente ~ '^(trabajadores|up|pdg|sistemas|admin):[a-z0-9_-]{1,40}$');
alter table public.oficina_reuniones drop constraint oficina_reuniones_convoca_check,
  add constraint oficina_reuniones_convoca_check check (convoca ~ '^(trabajadores|up|pdg):[a-z0-9_-]{1,40}$');
alter table public.oficina_encuentros drop constraint oficina_encuentros_agente_check,
  add constraint oficina_encuentros_agente_check check (agente ~ '^(trabajadores|up|pdg|sistemas|admin):[a-z0-9_-]{1,40}$');
alter table public.oficina_vinculos drop constraint oficina_vinculos_a_check,
  add constraint oficina_vinculos_a_check check (a ~ '^(trabajadores|up|pdg):[a-z0-9_-]{1,40}$');
alter table public.oficina_vinculos drop constraint oficina_vinculos_b_check,
  add constraint oficina_vinculos_b_check check (b ~ '^(trabajadores|up|pdg):[a-z0-9_-]{1,40}$');
alter table public.oficina_conversacion drop constraint oficina_conversacion_agente_check,
  add constraint oficina_conversacion_agente_check check (agente ~ '^(trabajadores|up|pdg|sistemas|admin):[a-z0-9_-]{1,40}$');
alter table public.oficina_chat_general drop constraint oficina_chat_general_autor_check,
  add constraint oficina_chat_general_autor_check check (autor = 'daniela' or autor ~ '^(trabajadores|up|pdg|sistemas):[a-z0-9_-]{1,40}$');
alter table public.oficina_corazon drop constraint oficina_corazon_agente_check,
  add constraint oficina_corazon_agente_check check (agente ~ '^(trabajadores|up|pdg|sistemas):[a-z0-9_-]{1,40}$');
