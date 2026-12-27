-- Archivar la Oficina: se apagan los crons que solo servían a la Oficina. Los datos (oficina_*, sb_correo,
-- maria_misiones) y las funciones quedan como estaban: para volver a prenderlos están en
-- 20261209010000_operador_github_y_tareas_cerradas.sql y 20261206162216_cron_maria_directora.sql.
-- No se toca agentes-orquestador (la «María» que consolida los chequeos en process_reports para Hoy y BS67).
do $$
declare j text;
begin
  foreach j in array array['maria-directora', 'oficina-cerrar-tareas', 'operador-github'] loop
    if exists (select 1 from cron.job where jobname = j) then
      perform cron.unschedule(j);
    end if;
  end loop;
end $$;

-- Limpieza de seguridad: pdg_agentes_no_revivir es solo el trigger de pdg_agentes; nadie la tiene que poder
-- llamar desde la API (hoy se podía hasta sin iniciar sesión). El trigger sigue funcionando igual.
revoke execute on function public.pdg_agentes_no_revivir() from public, anon, authenticated;
