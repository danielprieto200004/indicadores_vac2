-- ============================================================
-- 015 · DESDUPLICAR ANTES DE RESTRINGIR
--
-- En los datos actuales hay 6 combinaciones (indicador, trimestre)
-- con más de un reporte — 7 filas sobrantes. El caso más claro:
-- un indicador de Currículo con TRES reportes idénticos el mismo
-- día, con el mismo texto y el mismo valor. Son clics repetidos en
-- guardar, no correcciones: hoy nada lo impide.
--
-- El índice único de la migración 016 fallaría con esas filas
-- presentes, así que primero hay que resolverlas. NO se borran:
-- se mueven a una tabla de archivo, porque un reporte es evidencia
-- institucional y borrarlo en una migración no es aceptable.
--
-- Criterio: se conserva el MÁS RECIENTE de cada grupo (por
-- `created_at`), que es el que la vista `vw_contribution_latest`
-- venía mostrando. Es decir, lo que las pantallas ya enseñaban no
-- cambia; solo desaparecen duplicados que nadie estaba viendo.
-- ============================================================

create table if not exists public.progress_updates_archive (
  like public.progress_updates including all
);

alter table public.progress_updates_archive
  add column if not exists archived_at timestamptz not null default now(),
  add column if not exists archived_reason text;

-- Mover los duplicados (todos menos el más reciente de cada grupo).
with rankeados as (
  select
    id,
    row_number() over (
      partition by contribution_id, date_trunc('quarter', period_end)
      order by created_at desc, id desc
    ) as rn
  from public.progress_updates
),
sobrantes as (
  select id from rankeados where rn > 1
),
movidos as (
  insert into public.progress_updates_archive
  select u.*, now(), 'duplicado por (indicador, trimestre) — migración 015'
  from public.progress_updates u
  join sobrantes s on s.id = u.id
  returning id
)
delete from public.progress_updates u
using movidos m
where u.id = m.id;

-- Mismo tratamiento para los indicadores propios (hoy sin duplicados,
-- pero la migración debe ser correcta si se corre en otro entorno).
create table if not exists public.area_own_updates_archive (
  like public.area_own_updates including all
);

alter table public.area_own_updates_archive
  add column if not exists archived_at timestamptz not null default now(),
  add column if not exists archived_reason text;

with rankeados as (
  select
    id,
    row_number() over (
      partition by indicator_id, date_trunc('quarter', report_date)
      order by created_at desc, id desc
    ) as rn
  from public.area_own_updates
),
sobrantes as (
  select id from rankeados where rn > 1
),
movidos as (
  insert into public.area_own_updates_archive
  select u.*, now(), 'duplicado por (indicador, trimestre) — migración 015'
  from public.area_own_updates u
  join sobrantes s on s.id = u.id
  returning id
)
delete from public.area_own_updates u
using movidos m
where u.id = m.id;

-- El archivo solo lo consulta un administrador.
alter table public.progress_updates_archive enable row level security;
alter table public.area_own_updates_archive enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='progress_updates_archive' and policyname='archive_admin_read') then
    create policy archive_admin_read on public.progress_updates_archive
      for select using (public.is_admin());
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='area_own_updates_archive' and policyname='own_archive_admin_read') then
    create policy own_archive_admin_read on public.area_own_updates_archive
      for select using (public.is_admin());
  end if;
end $$;
