-- Limpieza de BS67 (2 de 2): las tablas de Mi nicho, Búsquedas en Google y Mis cosas. Se aplica recién cuando la
-- versión sin esas pantallas está publicada. La copia ya quedó en respaldo_20270102 (parte 1).
create or replace function public.limpiar_historial()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  corridas int;
  reportes int;
begin
  delete from public.trabajos_corridas where iniciado_at < now() - interval '90 days';
  get diagnostics corridas = row_count;
  delete from public.process_reports where iniciado_at < now() - interval '30 days';
  get diagnostics reportes = row_count;
  return jsonb_build_object('trabajos_corridas', corridas, 'process_reports', reportes);
end;
$function$;

drop function public.search_console_top;
drop function public.ubicacion_nuevo_token;
drop function public.ubicacion_tiene_token;
drop table public.noticias, public.noticias_medios;
drop table public.search_console_detalle, public.search_console_dias, public.search_console_sitios;
drop table public.ubicaciones, public.ubicacion_tokens;
