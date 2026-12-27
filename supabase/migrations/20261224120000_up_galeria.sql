-- Galería de UP: tus videos, donde participaste y tus perfiles. Solo la dueña la ve y la edita.
create table public.up_galeria (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('propio', 'invitada', 'perfil')),
  titulo text not null,
  url text not null,
  fuente text,
  miniatura text,
  anio integer,
  nota text,
  created_at timestamptz not null default now(),
  unique (owner_id, url)
);

alter table public.up_galeria enable row level security;
create policy up_galeria_lee on public.up_galeria for select to authenticated using (owner_id = auth.uid());
create policy up_galeria_crea on public.up_galeria for insert to authenticated with check (owner_id = auth.uid());
create policy up_galeria_edita on public.up_galeria for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy up_galeria_borra on public.up_galeria for delete to authenticated using (owner_id = auth.uid());

-- Lo que se encontró en internet el 24/12/2026 (buscado con tu permiso).
with duena as (select distinct owner_id from public.up_calendario)
insert into public.up_galeria (owner_id, tipo, titulo, url, fuente, miniatura, anio, nota)
select duena.owner_id, v.tipo, v.titulo, v.url, v.fuente, v.miniatura, v.anio, v.nota
from duena, (values
  ('propio', 'River Plate: todo lo que dejó la primera fecha del Campeonato YPF', 'https://www.youtube.com/watch?v=SLDfjIeRO1E', 'YouTube', 'https://i.ytimg.com/vi/SLDfjIeRO1E/hqdefault.jpg', 2021, 'Tu informe del plantel: debut, lesiones y convocatorias.'),
  ('propio', 'Silvana Villalobos y su visión sobre la Selección Argentina', 'https://www.youtube.com/watch?v=MK4erCTIQtA', 'YouTube', 'https://i.ytimg.com/vi/MK4erCTIQtA/hqdefault.jpg', 2021, 'Entrevista en Espacio Fútbol.'),
  ('propio', 'Silvana Villalobos y el rendimiento de Gimena Blanco', 'https://www.youtube.com/watch?v=7ZQ01VjOdSw', 'YouTube', 'https://i.ytimg.com/vi/7ZQ01VjOdSw/hqdefault.jpg', 2021, null),
  ('propio', 'Candela Cejas: entrevista', 'https://www.youtube.com/watch?v=J9PhffQm80Q', 'YouTube', 'https://i.ytimg.com/vi/J9PhffQm80Q/hqdefault.jpg', 2020, 'Sus inicios en el fútbol. 16 minutos.'),
  ('propio', 'Candela Cejas: adelanto', 'https://www.youtube.com/watch?v=zQeywiVf-0w', 'YouTube', 'https://i.ytimg.com/vi/zQeywiVf-0w/hqdefault.jpg', 2020, null),
  ('propio', 'TP televisión', 'https://www.youtube.com/watch?v=IIaWbf72xLI', 'YouTube', 'https://i.ytimg.com/vi/IIaWbf72xLI/hqdefault.jpg', 2020, null),
  ('propio', 'Emanuel Ortiz: volante y lateral por izquierda', 'https://www.youtube.com/watch?v=bc0Dp3x57IU', 'YouTube', 'https://i.ytimg.com/vi/bc0Dp3x57IU/hqdefault.jpg', 2019, 'Video de presentación de un jugador.'),
  ('propio', 'El nieto, de Santiago Varela (Teatro por la Identidad)', 'https://www.youtube.com/watch?v=WQYPCw7qm2s', 'YouTube', 'https://i.ytimg.com/vi/WQYPCw7qm2s/hqdefault.jpg', 2019, 'Audio del monólogo.'),
  ('propio', 'Lumiton, Museo de Cine', 'https://www.youtube.com/watch?v=fmL7rvIE1-k', 'YouTube', 'https://i.ytimg.com/vi/fmL7rvIE1-k/hqdefault.jpg', 2019, null),
  ('propio', 'Todo Cole: nota a Esteban Ruiz Díaz', 'https://www.youtube.com/watch?v=ss2-fQO41GU', 'YouTube', 'https://i.ytimg.com/vi/ss2-fQO41GU/hqdefault.jpg', 2017, 'Programa de Colegiales.'),
  ('invitada', 'Tierra Dorada T1 E3 (WumSports)', 'https://www.youtube.com/watch?v=TVyWOiMy_F4&t=1568s', 'YouTube', 'https://i.ytimg.com/vi/TVyWOiMy_F4/hqdefault.jpg', 2021, 'Tu columna de la Liga Femenina de básquet, desde el minuto 26.'),
  ('invitada', 'Post partido Argentina 4-1 Bolivia (CAD Fútbol)', 'https://www.youtube.com/watch?v=-PK_IavOL_E', 'YouTube', 'https://i.ytimg.com/vi/-PK_IavOL_E/hqdefault.jpg', 2021, 'Parte del panel.'),
  ('invitada', 'Notera en DeporTV: fútbol femenino de Primera', 'https://icdb.tv/person/10162/Daniela-Portela-Chain', 'icdb.tv', null, 2022, '10 partidos en DeporTV.'),
  ('perfil', 'X: @danielachain', 'https://x.com/danielachain', 'X', null, null, null),
  ('perfil', 'Instagram: @danielachain', 'https://www.instagram.com/danielachain/', 'Instagram', null, null, null),
  ('perfil', 'LinkedIn', 'https://ar.linkedin.com/in/daniela-portela-chain-b19379163', 'LinkedIn', null, null, null),
  ('perfil', 'YouTube: tu canal', 'https://www.youtube.com/@danielaportela3567', 'YouTube', null, null, null)
) as v (tipo, titulo, url, fuente, miniatura, anio, nota)
on conflict (owner_id, url) do nothing;

-- Primer borrador de tu guía de voz, sacado de cómo hablás en esos videos. Lo podés cambiar en «Tu voz».
insert into public.up_voz (owner_id, como_hablo)
select distinct owner_id, $voz$Primero el dato y después la explicación. Ordeno con «con respecto a…», «por un lado… por el otro lado» y «recordemos que…».
Le doy contexto a quien no sabe del tema (cómo se juega un torneo, por qué una lesión es complicada) sin ponerme técnica.
Cierro con una opinión corta y mía: «me parece que…», «yo creo que…».
Rioplatense y cercana: «bueno», «por ahí», «así que bueno». En X, frases cortas y algún emoji suelto.
Me presento como: marketing digital y contenidos; construyo herramientas con datos e IA.$voz$
from public.up_calendario
on conflict (owner_id) do nothing;
