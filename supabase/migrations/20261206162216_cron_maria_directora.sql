-- María directora: cada 3 minutos avanza un paso de cada misión activa (si no hay ninguna, no hace nada).
select cron.schedule('maria-directora', '*/3 * * * *', $$
  select net.http_post(
    url := 'https://itultpcdafpxpgtblgfb.supabase.co/functions/v1/maria-directora',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_jK_ebdVy29E9sKQA4sd3Qw_X4YJJ4Qu',
      'x-trabajador-secreto', (select decrypted_secret from vault.decrypted_secrets where name = 'trabajadores_secreto')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$$);
