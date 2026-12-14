-- Una versión vieja de la app (guardada en el navegador o en el celular) vuelve a sembrar los agentes que faltan. Los
-- retirados no se vuelven a crear: el alta se ignora en silencio (la app vieja no da error) y se sacan los que revivieron.
create or replace function public.pdg_agentes_no_revivir() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.pdg_agentes_retirados r where r.owner_id = new.owner_id and r.clave = new.clave) then
    return null;
  end if;
  return new;
end $$;

drop trigger if exists pdg_agentes_no_revivir on public.pdg_agentes;
create trigger pdg_agentes_no_revivir before insert on public.pdg_agentes
  for each row execute function public.pdg_agentes_no_revivir();

delete from public.pdg_agentes a using public.pdg_agentes_retirados r where r.owner_id = a.owner_id and r.clave = a.clave;
