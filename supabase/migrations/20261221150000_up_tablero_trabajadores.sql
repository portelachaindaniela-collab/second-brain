-- UP: tablero de trabajadores. Cada pieza tiene una tarea por trabajador que la toca (Redactor, Diseñador, vos,
-- Publicador…). Las entregas entre trabajadores las hace la base sola: cada vez que una pieza cambia (la escribe el
-- pipeline, la arma el Diseñador, la aprobás desde cualquier pantalla, sale publicada), up_tablero_sincronizar deja
-- las tareas como corresponden. Los trabajadores marcan «trabajando» cuando empiezan (up-pipeline, up-disenador).
-- Estratega, Filmmaker, Editora y Analista todavía no tienen tareas: se suman cuando empiecen a trabajar.
create table if not exists public.up_tareas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  pieza_id uuid not null references public.up_piezas(id) on delete cascade,
  fecha date not null,
  red text not null,
  trabajador text not null check (trabajador in ('estratega', 'redactor', 'disenador', 'filmmaker', 'editora', 'daniela', 'publicador', 'analista')),
  estado text not null check (estado in ('esperando', 'trabajando', 'hecha', 'trabada')),
  pedido text not null,
  nota text,
  creada_at timestamptz not null default now(),
  empezada_at timestamptz,
  terminada_at timestamptz,
  actualizada_at timestamptz not null default now(),
  unique (pieza_id, trabajador)
);
create index if not exists up_tareas_tablero_idx on public.up_tareas (owner_id, trabajador, estado);

alter table public.up_tareas enable row level security;
drop policy if exists up_tareas_duena on public.up_tareas;
create policy up_tareas_duena on public.up_tareas for select to authenticated using (owner_id = auth.uid());

-- Pone (o actualiza) la tarea de un trabajador sobre una pieza. Si no cambió nada, no la toca.
create or replace function public.up_tarea_poner(p public.up_piezas, p_trabajador text, p_estado text, p_pedido text, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into up_tareas (owner_id, pieza_id, fecha, red, trabajador, estado, pedido, nota, empezada_at, terminada_at)
  values (p.owner_id, p.id, p.fecha, p.red, p_trabajador, p_estado, p_pedido, p_nota,
          case when p_estado = 'trabajando' then now() end, case when p_estado = 'hecha' then now() end)
  on conflict (pieza_id, trabajador) do update set
    estado = excluded.estado,
    pedido = excluded.pedido,
    nota = excluded.nota,
    fecha = excluded.fecha,
    empezada_at = case when excluded.estado = 'trabajando' and up_tareas.estado <> 'trabajando' then now() else up_tareas.empezada_at end,
    terminada_at = case when excluded.estado = 'hecha' then coalesce(up_tareas.terminada_at, now()) end,
    actualizada_at = now()
  where (up_tareas.estado, up_tareas.pedido, up_tareas.nota, up_tareas.fecha)
    is distinct from (excluded.estado, excluded.pedido, excluded.nota, excluded.fecha);
end $$;

-- Saca la tarea de un trabajador si todavía no la terminó (por ejemplo, la pieza volvió a escribirse).
create or replace function public.up_tarea_sacar(p public.up_piezas, p_trabajador text)
returns void language sql security definer set search_path = public as $$
  delete from up_tareas where pieza_id = p.id and trabajador = p_trabajador and estado <> 'hecha';
$$;

-- Quién tiene cada pieza, según cómo está. Es la misma regla que muestra la pantalla Tablero (src/up/tablero.mjs).
create or replace function public.up_tablero_sincronizar(p public.up_piezas)
returns void language plpgsql security definer set search_path = public as $$
declare
  formato text := p.contenido->>'formato';
  nombre_red text := case p.red when 'linkedin' then 'LinkedIn' when 'instagram' then 'Instagram' else 'X' end;
  disena boolean := p.red = 'instagram' and coalesce(p.contenido->>'formato', '') in ('carrusel', 'reel');
  diseno_listo boolean := p.texto is not null and p.assets_texto is not distinct from p.texto;
  sin_assets boolean := coalesce(cardinality(p.assets), 0) = 0;
  automatica boolean := p.red = 'linkedin';
  pedido_redactor text := case
    when p.red = 'instagram' and formato = 'reel' then 'Escribir el guion del reel'
    when p.red = 'instagram' and formato = 'carrusel' then 'Escribir el carrusel de Instagram'
    else 'Escribir el post de ' || nombre_red end;
begin
  -- Redactor
  if p.estado = 'falta_info' then
    perform up_tarea_poner(p, 'redactor', 'trabada', pedido_redactor, 'Espera tu respuesta: ' || coalesce(p.pregunta, 'falta un dato'));
  elsif p.estado = 'error' then
    perform up_tarea_poner(p, 'redactor', 'trabada', pedido_redactor, coalesce(p.motivo_revision, 'No pudo escribirlo.'));
  elsif p.texto is null then
    perform up_tarea_poner(p, 'redactor', 'esperando', pedido_redactor);
  else
    perform up_tarea_poner(p, 'redactor', 'hecha', pedido_redactor);
  end if;

  -- Diseñador: carruseles y reels de Instagram, cuando ya hay texto.
  if disena and p.texto is not null and p.estado <> 'publicado' then
    if not diseno_listo then
      perform up_tarea_poner(p, 'disenador', 'esperando', case when formato = 'reel' then 'Armar el video del reel' else 'Armar las placas del carrusel' end);
    elsif sin_assets then
      perform up_tarea_poner(p, 'disenador', 'trabada', case when formato = 'reel' then 'Armar el video del reel' else 'Armar las placas del carrusel' end,
        'No pudo armarlo: el texto no trae ' || case when formato = 'reel' then 'escenas.' else 'placas.' end);
    else
      perform up_tarea_poner(p, 'disenador', 'hecha', case when formato = 'reel' then 'Armar el video del reel' else 'Armar las placas del carrusel' end);
    end if;
  elsif disena and p.texto is null then
    perform up_tarea_sacar(p, 'disenador');
  end if;

  -- Vos (Daniela)
  if p.estado = 'falta_info' then
    perform up_tarea_poner(p, 'daniela', 'esperando', 'Responder la pregunta del Redactor', p.pregunta);
  elsif p.estado = 'revision' then
    perform up_tarea_poner(p, 'daniela', 'esperando', 'Revisar lo que marcó el revisor', p.motivo_revision);
  elsif p.estado = 'pendiente' and disena and diseno_listo and sin_assets then
    perform up_tarea_poner(p, 'daniela', 'esperando', 'Corregir el texto para que el Diseñador pueda armarlo',
      'Cada ' || case when formato = 'reel' then 'escena tiene que empezar con «Escena 1.», «Escena 2.»…' else 'placa tiene que empezar con «Placa 1.», «Placa 2.»…' end);
  elsif p.estado = 'pendiente' and p.texto is not null and (not disena or diseno_listo) then
    perform up_tarea_poner(p, 'daniela', 'esperando', 'Aprobar el post de ' || nombre_red);
  elsif p.estado = 'aprobado' and not automatica then
    perform up_tarea_poner(p, 'daniela', 'esperando', 'Publicarlo vos en ' || nombre_red || ' y tocar Publicado');
  elsif p.estado = 'aprobado' then
    perform up_tarea_poner(p, 'daniela', 'hecha', 'Aprobar el post de ' || nombre_red);
  elsif p.estado = 'publicado' then
    perform up_tarea_poner(p, 'daniela', 'hecha', case when automatica then 'Aprobar el post de ' else 'Publicarlo vos en ' end || nombre_red);
  else
    perform up_tarea_sacar(p, 'daniela');
  end if;

  -- Publicador: por ahora publica solo en LinkedIn.
  if automatica and p.estado = 'aprobado' and p.error_publicacion is not null then
    perform up_tarea_poner(p, 'publicador', 'trabada', 'Publicar en LinkedIn a su hora', p.error_publicacion);
  elsif automatica and p.estado = 'aprobado' then
    perform up_tarea_poner(p, 'publicador', 'esperando', 'Publicar en LinkedIn a su hora');
  elsif automatica and p.estado = 'publicado' then
    perform up_tarea_poner(p, 'publicador', 'hecha', 'Publicar en LinkedIn a su hora');
  elsif automatica then
    perform up_tarea_sacar(p, 'publicador');
  end if;
end $$;

create or replace function public.up_tablero_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform up_tablero_sincronizar(new);
  return new;
end $$;

drop trigger if exists up_piezas_tablero on public.up_piezas;
create trigger up_piezas_tablero after insert or update of estado, texto, assets, assets_texto, error_publicacion, pregunta, motivo_revision, contenido
  on public.up_piezas for each row execute function public.up_tablero_trigger();

-- Nadie las llama desde la app: las usa el trigger.
revoke execute on function public.up_tarea_poner(public.up_piezas, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.up_tarea_sacar(public.up_piezas, text) from public, anon, authenticated;
revoke execute on function public.up_tablero_sincronizar(public.up_piezas) from public, anon, authenticated;
revoke execute on function public.up_tablero_trigger() from public, anon, authenticated;

-- La pantalla Tablero se actualiza en vivo.
do $$ begin
  alter publication supabase_realtime add table public.up_tareas;
exception when duplicate_object then null; end $$;

-- Carga inicial: las piezas de la última semana en adelante.
select public.up_tablero_sincronizar(p) from public.up_piezas p
where p.fecha >= (now() at time zone 'America/Argentina/Buenos_Aires')::date - 7;
