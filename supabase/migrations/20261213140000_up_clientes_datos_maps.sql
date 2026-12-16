-- Clientes (UP): más datos de la ficha de Google Maps para la vista en tabla.
alter table public.up_clientes add column if not exists categoria text;
alter table public.up_clientes add column if not exists horarios text[] not null default '{}';
alter table public.up_clientes add column if not exists precio text;
alter table public.up_clientes add column if not exists situacion text;
alter table public.up_clientes add column if not exists lat double precision;
alter table public.up_clientes add column if not exists lng double precision;
