-- BOOCA, el radar laboral de Debi: cada oferta que revisó el trabajador, para no volver a evaluarla ni contársela dos veces.
-- Las que van se escriben en su planilla; acá queda también por qué se descartaron las otras.
create table public.radar_debi_vistas (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  clave text not null check (length(clave) <= 300),
  link text not null check (length(link) <= 1000),
  portal text not null check (length(portal) <= 40),
  titulo text not null default '' check (length(titulo) <= 300),
  empresa text check (length(empresa) <= 300),
  va boolean not null,
  motivo text check (length(motivo) <= 400),
  puesto text check (length(puesto) <= 200),
  area text check (area in ('Fraude y compliance', 'Seguros', 'Legal')),
  vista timestamptz not null default now(),
  avisada timestamptz,
  primary key (owner_id, clave)
);
create index radar_debi_vistas_avisar_idx on public.radar_debi_vistas (owner_id, va, avisada, vista desc);
alter table public.radar_debi_vistas enable row level security;
create policy "radar debi ver" on public.radar_debi_vistas for select to authenticated using (owner_id = (select auth.uid()));
create policy "radar debi borrar" on public.radar_debi_vistas for delete to authenticated using (owner_id = (select auth.uid()));

alter table public.trabajadores drop constraint trabajadores_color_check;
alter table public.trabajadores add constraint trabajadores_color_check
  check (color in ('ambar', 'azul', 'violeta', 'rosa', 'cian', 'lima', 'arena', 'fucsia', 'bordo', 'menta'));

-- El mail de Debi no va acá (el repo es público): se carga en parametros.mail_para desde el panel de Trabajadores.
insert into public.trabajadores (clave, funcion, nombre, descripcion, tipo, activo, frecuencia, minutos_trabado, color, parametros) values
('radar_debi', 'trabajador-radar-debi', 'BOOCA',
 'El radar laboral de Debi: busca ofertas de fraude y compliance, siniestros de seguros y puestos para estudiantes de Abogacía en LinkedIn, Bumeran y ZonaJobs; descarta las que piden título y las anota en la planilla de Debi. Si hay nuevas, le manda un mail con el link.',
 'scraper', true, '41 11,20 * * *', 5, 'menta',
 '{"planilla": "1gibPkYtnD0sAqru1O2gG2Tmw2V0tnQu23TF4TnXp-mI", "mail_para": "", "max_ia_por_corrida": 25}'::jsonb);
