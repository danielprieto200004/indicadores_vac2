-- ============================================================
-- 016 · ATAR LOS REPORTES A UN PERIODO
--
-- Requiere 014 (tabla de periodos) y 015 (sin duplicados).
--
-- Después de esto un indicador tiene, como máximo, UN reporte por
-- trimestre. Reportar dos veces en el mismo periodo deja de crear
-- una fila nueva: actualiza la existente. Eso es lo que evita los
-- tres reportes idénticos que encontramos.
--
-- OJO: esto NO convierte la bitácora en un registro único. Sigue
-- habiendo una fila por trimestre, así que el historial y los
-- comentarios de cada entrega se conservan intactos.
-- ============================================================

alter table public.progress_updates
  add column if not exists period_id uuid references public.report_periods(id);

alter table public.area_own_updates
  add column if not exists period_id uuid references public.report_periods(id);

-- Backfill: cada reporte cae en el trimestre que contiene su fecha.
update public.progress_updates u
set period_id = p.id
from public.report_periods p
where u.period_id is null
  and u.period_end between p.period_start and p.period_end;

update public.area_own_updates u
set period_id = p.id
from public.report_periods p
where u.period_id is null
  and u.report_date between p.period_start and p.period_end;

-- Verificación dura: si algo quedó sin periodo, la migración se detiene
-- en vez de dejar datos a medias.
do $$
declare
  faltan_c int;
  faltan_o int;
begin
  select count(*) into faltan_c from public.progress_updates where period_id is null;
  select count(*) into faltan_o from public.area_own_updates where period_id is null;

  if faltan_c > 0 or faltan_o > 0 then
    raise exception
      'Quedaron reportes sin periodo (aportes: %, propios: %). Revisa que 014 sembró todos los años antes de continuar.',
      faltan_c, faltan_o;
  end if;
end $$;

alter table public.progress_updates alter column period_id set not null;
alter table public.area_own_updates  alter column period_id set not null;

create index if not exists idx_updates_period on public.progress_updates(period_id);
create index if not exists idx_own_updates_period on public.area_own_updates(period_id);

-- La restricción que impide el duplicado.
create unique index if not exists uq_update_por_periodo
  on public.progress_updates(contribution_id, period_id);

create unique index if not exists uq_own_update_por_periodo
  on public.area_own_updates(indicator_id, period_id);

-- ------------------------------------------------------------
-- Las vistas pasan a exponer el periodo, para que la aplicación deje
-- de deducir el trimestre a partir de la fecha.
-- ------------------------------------------------------------
drop view if exists public.vw_macro_rollup;
drop view if exists public.vw_contribution_latest;

create view public.vw_contribution_latest as
select distinct on (u.contribution_id)
  u.contribution_id,
  u.id as update_id,
  u.period_id,
  p.year  as period_year,
  p.quarter as period_quarter,
  u.period_start,
  u.period_end,
  u.percent,
  u.current_value,
  u.traffic_light,
  u.comment,
  u.evidence_path,
  u.evidence_link,
  u.created_at
from public.progress_updates u
join public.report_periods p on p.id = u.period_id
order by u.contribution_id, p.year desc, p.quarter desc, u.created_at desc;

drop view if exists public.vw_area_own_latest;

create view public.vw_area_own_latest as
select distinct on (u.indicator_id)
  u.indicator_id,
  u.id as update_id,
  u.period_id,
  p.year  as period_year,
  p.quarter as period_quarter,
  u.report_date,
  u.percent,
  u.current_value,
  u.traffic_light,
  u.comment,
  u.evidence_path,
  u.evidence_link,
  u.created_at
from public.area_own_updates u
join public.report_periods p on p.id = u.period_id
order by u.indicator_id, p.year desc, p.quarter desc, u.created_at desc;

-- ------------------------------------------------------------
-- `vw_macro_rollup` hubo que eliminarla arriba porque depende de
-- `vw_contribution_latest`. Se recrea IDÉNTICA en su lógica: la
-- plataforma actual la usa en /app/macros y no debe cambiar de
-- comportamiento por esta migración.
--
-- Regla intacta: un macro solo está completo si TODAS sus
-- contribuciones activas están en verde, y el semáforo prioriza
-- rojo > naranja > verde.
-- ------------------------------------------------------------
create or replace view public.vw_macro_rollup as
with areas_active as (
  select count(*)::int as total
  from public.areas a
  where a.active = true
),
latest as (
  select l.contribution_id, l.percent, l.traffic_light, l.period_end, l.current_value
  from public.vw_contribution_latest l
)
select
  m.id as macro_id,
  m.year,
  m.reto,
  m.indicador,
  m.meta_1_value,
  m.meta_1_desc,
  m.meta_2_value,
  m.meta_2_desc,

  count(c.id) filter (where c.active) as contributions_count,
  count(distinct c.area_id) filter (where c.active) as contributing_areas_count,
  (select total from areas_active) as areas_active_count,
  greatest(0, (select total from areas_active) - count(distinct c.area_id) filter (where c.active)) as missing_areas_count,

  count(latest.contribution_id) filter (where c.active and latest.contribution_id is not null) as contributions_with_updates,
  count(*) filter (where c.active and latest.traffic_light = 'verde') as contributions_completed_count,
  count(*) filter (where c.active and latest.traffic_light in ('naranja','rojo')) as contributions_risk_count,
  count(*) filter (where c.active and latest.contribution_id is null) as contributions_without_updates_count,

  avg(latest.percent) filter (where c.active) as macro_percent_avg,
  case
    when count(c.id) filter (where c.active) = 0 then null
    when count(*) filter (where c.active and latest.traffic_light = 'verde') = count(c.id) filter (where c.active) then 100::numeric
    else least(99.99::numeric, avg(latest.percent) filter (where c.active and latest.percent is not null))
  end as macro_percent_strict,

  case
    when count(c.id) filter (where c.active) = 0 then false
    when count(*) filter (where c.active and latest.traffic_light = 'verde') = count(c.id) filter (where c.active) then true
    else false
  end as macro_is_complete,

  case
    when count(latest.contribution_id) filter (where c.active and latest.traffic_light is not null) = 0 then null
    when count(*) filter (where c.active and latest.traffic_light = 'rojo') > 0 then 'rojo'::public.traffic_light
    when count(*) filter (where c.active and latest.traffic_light = 'naranja') > 0 then 'naranja'::public.traffic_light
    when count(*) filter (where c.active and latest.traffic_light = 'verde') = count(c.id) filter (where c.active) then 'verde'::public.traffic_light
    else 'naranja'::public.traffic_light
  end as macro_traffic_light

from public.macro_challenges m
left join public.area_contributions c on c.macro_id = m.id and c.year = m.year
left join latest on latest.contribution_id = c.id
group by m.id, m.year, m.reto, m.indicador, m.meta_1_value, m.meta_1_desc, m.meta_2_value, m.meta_2_desc;
