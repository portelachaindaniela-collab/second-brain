-- 1) Operador · GitHub: la última corrida de cada Action del repo (la escribe la función operador-github cada hora).
create table if not exists public.oficina_github (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workflow text not null,
  nombre text not null,
  run_id bigint not null,
  conclusion text not null check (conclusion in ('success', 'failure')),
  url text,
  at timestamptz,
  breve text,
  explicacion text,
  solicitud_id bigint references public.oficina_solicitudes(id) on delete set null,
  revisado timestamptz not null default now(),
  primary key (owner_id, workflow)
);
alter table public.oficina_github enable row level security;
drop policy if exists oficina_github_duena on public.oficina_github;
create policy oficina_github_duena on public.oficina_github for select using (owner_id = auth.uid());

-- Los pedidos de arreglo que deja el Operador.
alter table public.oficina_solicitudes drop constraint if exists oficina_solicitudes_origen_check;
alter table public.oficina_solicitudes add constraint oficina_solicitudes_origen_check
  check (origen = any (array['reunion', 'manual', 'agente', 'propuesta', 'operador']));

-- 2) Tareas de las reuniones: las que nadie de la oficina puede hacer se cierran solas, con una nota. La nota también
-- dice quién hizo las que hacen los agentes solos (María directora).
alter table public.oficina_tareas add column if not exists nota text check (length(nota) <= 500);
alter table public.oficina_tareas drop constraint if exists oficina_tareas_estado_check;
alter table public.oficina_tareas add constraint oficina_tareas_estado_check
  check (estado = any (array['pendiente', 'en_curso', 'hecha', 'cerrada']));

create or replace function public.oficina_cerrar_tareas_viejas() returns integer
language sql security definer set search_path = public as $$
  with cerradas as (
    update public.oficina_tareas
       set estado = 'cerrada', actualizada = now(),
           nota = case when vence is not null
             then 'Se cerró sola: venció hace más de una semana y nadie de la oficina la podía hacer. Si hace falta, pedila a Sistemas.'
             else 'Se cerró sola: pasaron dos semanas sin fecha y nadie de la oficina la podía hacer. Si hace falta, pedila a Sistemas.' end
     where estado in ('pendiente', 'en_curso')
       and (vence < current_date - 7 or (vence is null and creada < now() - interval '14 days'))
    returning 1)
  select count(*)::int from cerradas;
$$;
revoke all on function public.oficina_cerrar_tareas_viejas() from public, anon, authenticated;
select public.oficina_cerrar_tareas_viejas();
select cron.schedule('oficina-cerrar-tareas', '15 6 * * *', $$ select public.oficina_cerrar_tareas_viejas(); $$);

-- 3) El cron del Operador: cada hora, al minuto 20.
select cron.schedule('operador-github', '20 * * * *', $$
  select net.http_post(
    url := 'https://itultpcdafpxpgtblgfb.supabase.co/functions/v1/operador-github',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_jK_ebdVy29E9sKQA4sd3Qw_X4YJJ4Qu',
      'x-trabajador-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'trabajadores_secreto')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$$);
