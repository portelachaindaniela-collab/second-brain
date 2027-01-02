-- La Oficina se sacó de la app: sus tablas pasan, con todo lo que tienen, al esquema respaldo_20270102_oficina, que
-- no se ve desde la API. Se aplica recién cuando la versión sin Oficina está publicada.
create schema respaldo_20270102_oficina;
revoke all on schema respaldo_20270102_oficina from public, anon, authenticated;

alter table public.oficina_actas set schema respaldo_20270102_oficina;
alter table public.oficina_tareas set schema respaldo_20270102_oficina;
alter table public.oficina_solicitudes set schema respaldo_20270102_oficina;
alter table public.oficina_reuniones set schema respaldo_20270102_oficina;
alter table public.oficina_conversacion set schema respaldo_20270102_oficina;
alter table public.oficina_momentos set schema respaldo_20270102_oficina;
alter table public.oficina_chat_general set schema respaldo_20270102_oficina;
alter table public.oficina_github set schema respaldo_20270102_oficina;
alter table public.maria_misiones set schema respaldo_20270102_oficina;
alter table public.sb_correo set schema respaldo_20270102_oficina;

alter publication supabase_realtime drop table respaldo_20270102_oficina.sb_correo;
drop function public.oficina_cerrar_tareas_viejas();
drop function public.oficina_administracion();
drop function public.oficina_conexiones();
drop function public.oficina_operador();
