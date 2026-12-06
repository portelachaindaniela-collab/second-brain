-- Correo de Second Brain: Daniela y los agentes se escriben adentro de SB (no hay correo de afuera).
-- de / para: 'daniela' o el id de un agente ('trabajadores:maria', 'pdg:seo-audit', 'up:redactor'...).
create table public.sb_correo (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  de text not null check (length(de) between 1 and 80),
  para text not null check (length(para) between 1 and 80),
  asunto text not null check (length(trim(asunto)) > 0 and length(asunto) <= 200),
  cuerpo text not null default '' check (length(cuerpo) <= 60000),
  hilo_id bigint references public.sb_correo(id) on delete cascade,
  mision_id bigint,
  leido boolean not null default false,
  creado timestamptz not null default now()
);
create index sb_correo_bandeja on public.sb_correo (owner_id, para, creado desc);
create index sb_correo_hilo on public.sb_correo (hilo_id);
alter table public.sb_correo enable row level security;
create policy "sb_correo dueña" on public.sb_correo for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Misiones de María: Daniela le da un objetivo grande; María arma el plan, reparte el trabajo entre los agentes,
-- revisa lo que entregan y arma el documento final. Avanza sola de a un paso por vuelta (cron maria-directora).
create table public.maria_misiones (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  objetivo text not null check (length(trim(objetivo)) > 0 and length(objetivo) <= 4000),
  titulo text,
  estado text not null default 'planificando' check (estado in ('planificando', 'trabajando', 'cerrando', 'terminada', 'pausada', 'error')),
  plan jsonb not null default '{}'::jsonb,
  indicaciones jsonb not null default '[]'::jsonb,
  documento text,
  doc_id uuid,
  error text,
  ocupada_hasta timestamptz,
  pasos int not null default 0,
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now()
);
create index maria_misiones_activas on public.maria_misiones (estado, actualizada);
alter table public.maria_misiones enable row level security;
create policy "maria_misiones dueña" on public.maria_misiones for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
alter table public.sb_correo add constraint sb_correo_mision_fkey foreign key (mision_id) references public.maria_misiones(id) on delete set null;
