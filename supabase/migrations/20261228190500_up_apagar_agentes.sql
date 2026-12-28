-- UP simple: se apagan las tareas programadas de los agentes de UP. No se borra ninguna tabla ni ningún dato.
select cron.unschedule(jobname) from cron.job
where jobname in ('up-pipeline', 'up-publicador', 'up-noruega', 'up-historial', 'up-campanas');
