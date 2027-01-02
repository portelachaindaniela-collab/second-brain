-- Limpieza de BS67 (1 de 2): lo que la app ya no usa. Antes de borrar, todo queda copiado en el esquema
-- respaldo_20270102 (fuera de la API: solo se ve desde el panel de Supabase).
create schema if not exists respaldo_20270102;
revoke all on schema respaldo_20270102 from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['nudges','social_accounts','social_posts','social_metrics','social_inbox','whatsapp_messages',
    'bs67_budget','bs67_budget_log','oficina_encuentros','oficina_vinculos','oficina_corazon','trabajadores',
    'noticias','noticias_medios','radar_debi_vistas','search_console_sitios','search_console_dias','search_console_detalle',
    'ubicaciones','ubicacion_tokens'] loop
    execute format('create table respaldo_20270102.%I as table public.%I', t, t);
    execute format('alter table respaldo_20270102.%I enable row level security', t);
  end loop;
end $$;

-- Canillita y BOOCA: al borrar el trabajador, su trigger saca la tarea programada.
delete from public.trabajadores where clave in ('canillita', 'radar_debi');
select cron.unschedule('search-console');

drop function public.bs67_reservar_presupuesto;
drop function public.bs67_confirmar_gasto;
drop function public.bs67_liberar_reserva;
drop table public.bs67_budget_log, public.bs67_budget;
drop table public.social_metrics, public.social_inbox, public.social_posts, public.social_accounts;
drop table public.whatsapp_messages, public.nudges;
drop table public.oficina_encuentros, public.oficina_vinculos, public.oficina_corazon;
drop table public.radar_debi_vistas;
