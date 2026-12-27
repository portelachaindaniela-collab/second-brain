-- YouTube como red de UP: el Redactor prepara título, descripción y guion de tus videos largos. Lo publicás vos.
alter table public.up_calendario drop constraint up_calendario_redes_check;
alter table public.up_calendario add constraint up_calendario_redes_check check (redes <@ '{linkedin,x,instagram,youtube}'::text[]);
alter table public.up_piezas drop constraint up_piezas_red_check;
alter table public.up_piezas add constraint up_piezas_red_check check (red in ('linkedin', 'x', 'instagram', 'youtube'));

-- El Tablero nombra bien a YouTube y su pedido.
create or replace function public.up_tablero_sincronizar(p public.up_piezas)
returns void language plpgsql security definer set search_path = public as $$
declare
  formato text := p.contenido->>'formato';
  nombre_red text := case p.red when 'linkedin' then 'LinkedIn' when 'instagram' then 'Instagram' when 'youtube' then 'YouTube' else 'X' end;
  disena boolean := p.red = 'instagram' and coalesce(p.contenido->>'formato', '') in ('carrusel', 'reel');
  diseno_listo boolean := p.texto is not null and p.assets_texto is not distinct from p.texto;
  sin_assets boolean := coalesce(cardinality(p.assets), 0) = 0;
  automatica boolean := p.red = 'linkedin';
  pedido_redactor text := case
    when p.red = 'instagram' and formato = 'reel' then 'Escribir el guion del reel'
    when p.red = 'instagram' and formato = 'carrusel' then 'Escribir el carrusel de Instagram'
    when p.red = 'youtube' then 'Escribir el título, la descripción y el guion del video'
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

revoke execute on function public.up_tablero_sincronizar(public.up_piezas) from public, anon, authenticated;
