-- UP: los trabajadores avisan cuándo arrancan y cuándo terminan, para que el Tablero muestre «Trabajando».
-- up-pipeline (Redactor) y up-disenador (Diseñador) llaman up_tareas_marcar con la clave de servicio:
-- - p_trabajando = true: sus tareas de esas piezas pasan a «trabajando» (las ya hechas no se tocan). La hora de
--   arranque se guarda solo la primera vez: si un trabajador se cae a mitad, el Tablero ve que lleva demasiado.
-- - p_trabajando = false: se vuelven a calcular según cómo quedó la pieza (hecha, trabada o en la fila).
create or replace function public.up_tareas_marcar(p_piezas uuid[], p_trabajador text, p_trabajando boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_trabajando then
    update up_tareas set estado = 'trabajando', empezada_at = coalesce(empezada_at, now()), actualizada_at = now()
    where pieza_id = any(p_piezas) and trabajador = p_trabajador and estado <> 'hecha' and estado <> 'trabajando';
  else
    perform up_tablero_sincronizar(p) from up_piezas p where p.id = any(p_piezas);
  end if;
end $$;

revoke execute on function public.up_tareas_marcar(uuid[], text, boolean) from public, anon, authenticated;
grant execute on function public.up_tareas_marcar(uuid[], text, boolean) to service_role;

-- Cuando una tarea deja de estar «trabajando», se borra la hora de arranque para la próxima vez.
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
    empezada_at = case when excluded.estado = 'trabajando' then coalesce(up_tareas.empezada_at, now()) end,
    terminada_at = case when excluded.estado = 'hecha' then coalesce(up_tareas.terminada_at, now()) end,
    actualizada_at = now()
  where (up_tareas.estado, up_tareas.pedido, up_tareas.nota, up_tareas.fecha)
    is distinct from (excluded.estado, excluded.pedido, excluded.nota, excluded.fecha);
end $$;
revoke execute on function public.up_tarea_poner(public.up_piezas, text, text, text, text) from public, anon, authenticated;

-- Cuando respondés una pregunta, tu tarea queda hecha y el Redactor pasa a la fila (antes seguía «Espera tu respuesta»
-- hasta que volvía a escribir). Por eso el trigger también mira respuesta.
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
  respondida boolean := p.estado = 'falta_info' and coalesce(btrim(p.respuesta), '') <> '';
begin
  -- Redactor
  if respondida then
    perform up_tarea_poner(p, 'redactor', 'esperando', pedido_redactor, 'Ya tiene tu respuesta.');
  elsif p.estado = 'falta_info' then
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
  if respondida then
    perform up_tarea_poner(p, 'daniela', 'hecha', 'Responder la pregunta del Redactor', p.pregunta);
  elsif p.estado = 'falta_info' then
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

drop trigger if exists up_piezas_tablero on public.up_piezas;
create trigger up_piezas_tablero after insert or update of estado, texto, assets, assets_texto, error_publicacion, pregunta, respuesta, motivo_revision, contenido
  on public.up_piezas for each row execute function public.up_tablero_trigger();
revoke execute on function public.up_tablero_sincronizar(public.up_piezas) from public, anon, authenticated;

select public.up_tablero_sincronizar(p) from public.up_piezas p where p.estado = 'falta_info';
