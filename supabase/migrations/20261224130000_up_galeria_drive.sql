-- Videos tuyos que estaban en tu Drive (los elegiste el 24/12/2026).
with duena as (select distinct owner_id from public.up_calendario)
insert into public.up_galeria (owner_id, tipo, titulo, url, fuente, anio, nota)
select duena.owner_id, 'propio', v.titulo, v.url, 'Google Drive', v.anio, v.nota
from duena, (values
  ('Final de TV', 'https://drive.google.com/file/d/1_tOOAtJBKJ8l523Joc_gIufZ8X-KsVpD/view', 2020, 'Examen final de la materia de TV del terciario.'),
  ('TP 17 - Pellegrini', 'https://drive.google.com/file/d/1n5odI87tIXpRyfHCKF_cIcO8fPa31wHV/view', 2020, 'Trabajo práctico del terciario.'),
  ('Antes del Scraping', 'https://drive.google.com/file/d/16Z6ZLIiKR5d1oqexqGnCwuJ6TeSJnK_Q/view', 2026, 'Para tu nuevo enfoque de datos e IA.'),
  ('Point Data Global: video promocional', 'https://drive.google.com/file/d/1arkk7DoyCRpelsmS78BgIEkFQIm0U_2Q/view', 2026, null)
) as v (titulo, url, anio, nota)
on conflict (owner_id, url) do nothing;
