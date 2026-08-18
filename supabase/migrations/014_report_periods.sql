-- ============================================================
-- 014 · PERIODOS DE REPORTE
--
-- Hasta ahora cada avance guardaba una fecha suelta (y de hecho
-- `period_start` = `period_end` en las 125 filas existentes: nunca
-- hubo rangos reales). Sin periodos formales no se puede:
--   · abrir y cerrar un trimestre
--   · decir "faltan 3 días para el corte"
--   · impedir dos reportes del mismo indicador en el mismo periodo
--   · comparar Q1 contra Q3 de forma confiable
--
-- Esta migración solo CREA la tabla y la siembra. No toca datos.
-- ============================================================

create table if not exists public.report_periods (
  id            uuid primary key default gen_random_uuid(),
  year          int not null,
  quarter       smallint not null check (quarter between 1 and 4),
  period_start  date not null,
  period_end    date not null,
  -- Cuándo se habilita y se cierra el reporte para las áreas.
  opens_at      timestamptz,
  closes_at     timestamptz,
  status        text not null default 'planned'
                  check (status in ('planned', 'open', 'closed')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (year, quarter)
);

create index if not exists idx_periods_year on public.report_periods(year, quarter);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'tr_periods_updated_at') then
    create trigger tr_periods_updated_at
      before update on public.report_periods
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- ------------------------------------------------------------
-- Siembra: los cuatro trimestres de cada año que ya tiene datos,
-- más el año siguiente para poder planear el cierre.
-- ------------------------------------------------------------
insert into public.report_periods (year, quarter, period_start, period_end, status)
select
  y.year,
  q.quarter,
  make_date(y.year, (q.quarter - 1) * 3 + 1, 1),
  (make_date(y.year, (q.quarter - 1) * 3 + 1, 1) + interval '3 months - 1 day')::date,
  'planned'
from (
  select distinct year from public.macro_challenges
  union
  select distinct year from public.area_contributions
  union
  select distinct year from public.area_own_indicators
  union
  select extract(year from now())::int
  union
  select extract(year from now())::int + 1
) y
cross join (select generate_series(1, 4) as quarter) q
on conflict (year, quarter) do nothing;

-- Los trimestres que ya recibieron reportes quedan cerrados; el que
-- corresponde a hoy queda abierto. El resto sigue en 'planned'.
update public.report_periods p
set status = 'closed'
where p.status = 'planned'
  and p.period_end < current_date
  and exists (
    select 1 from public.progress_updates u
    where u.period_end between p.period_start and p.period_end
  );

update public.report_periods
set status = 'open'
where status = 'planned'
  and current_date between period_start and period_end;

-- ------------------------------------------------------------
-- RLS: todos los miembros leen los periodos; solo admin los cambia.
-- ------------------------------------------------------------
alter table public.report_periods enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_periods' and policyname='periods_select_member') then
    create policy periods_select_member
      on public.report_periods for select
      using (public.is_member());
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_periods' and policyname='periods_admin_write') then
    create policy periods_admin_write
      on public.report_periods for all
      using (public.is_admin())
      with check (public.is_admin());
  end if;
end $$;
