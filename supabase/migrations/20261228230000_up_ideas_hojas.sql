-- «Ideas» en hojas: una por proyecto, y Daniela puede sumar las que quiera. Cada hoja tiene su temario.
alter table public.up_ideas drop constraint up_ideas_proyecto_check;
alter table public.up_ideas
  add column nombre text not null default '',
  add column orden integer not null default 0,
  add column temas jsonb not null default '[]' check (jsonb_typeof(temas) = 'array'); -- [{ id, tema, detalle, video, camara, instagram, linkedin, x, web }]
update public.up_ideas set nombre = 'Point Data Global', orden = 1 where proyecto = 'pdg';
update public.up_ideas set nombre = 'ODBA', orden = 2 where proyecto = 'odba';
update public.up_ideas set nombre = 'Radar Laboral', orden = 3 where proyecto = 'radar';
