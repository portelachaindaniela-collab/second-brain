-- UP: las piezas de días que ya pasaron y que nunca se aprobaron (borradores y preguntas sin responder) pasan a un
-- archivo. Ya no van a salir y llenaban Hoy y «Necesito que me cuentes» de preguntas viejas. Nada se pierde: quedan en
-- up_piezas_archivo (mismas columnas que up_piezas más archivada_at), que solo puede leer su dueña. Para recuperar
-- una, se copia de vuelta a up_piezas con sus columnas y se borra del archivo.
create table if not exists public.up_piezas_archivo (like public.up_piezas including defaults);
alter table public.up_piezas_archivo add column if not exists archivada_at timestamptz not null default now();
alter table public.up_piezas_archivo enable row level security;
drop policy if exists up_piezas_archivo_duena on public.up_piezas_archivo;
create policy up_piezas_archivo_duena on public.up_piezas_archivo for select to authenticated using (owner_id = auth.uid());

with viejas as (
  delete from public.up_piezas
  where fecha < (now() at time zone 'America/Argentina/Buenos_Aires')::date
    and estado in ('pendiente', 'falta_info', 'error', 'revision')
  returning *
)
insert into public.up_piezas_archivo select viejas.*, now() from viejas;
