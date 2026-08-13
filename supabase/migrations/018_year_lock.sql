-- ============================================================
-- 018 · CIERRE DE AÑO
--
-- Hoy no existe forma de cerrar un año: en enero habría que volver
-- a crear a mano 5 objetivos y 111 asignaciones con sus enunciados
-- de 40 palabras — unos 123 registros.
--
-- Esta migración aporta las dos piezas que faltan:
--   1. Marcar un año como cerrado y bloquear escritura sobre él.
--   2. Una función que hereda la estructura al año siguiente.
--
-- Lo que NUNCA se hereda son los reportes: el año nuevo arranca en
-- cero. Si se copiaran, el avance de 2027 nacería contaminado con
-- cifras de 2026.
-- ============================================================

create table if not exists public.plan_years (
  year        int primary key,
  status      text not null default 'abierto' check (status in ('abierto', 'cerrado')),
  closed_at   timestamptz,
  closed_by   uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

insert into public.plan_years (year, status)
select distinct year, 'abierto' from public.macro_challenges
on conflict (year) do nothing;

alter table public.plan_years enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='plan_years' and policyname='years_select_member') then
    create policy years_select_member on public.plan_years
      for select using (public.is_member());
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='plan_years' and policyname='years_admin_write') then
    create policy years_admin_write on public.plan_years
      for all using (public.is_admin()) with check (public.is_admin());
  end if;
end $$;

-- ------------------------------------------------------------
-- Bloqueo de escritura sobre un año cerrado.
--
-- Va como trigger y no como policy porque el año del reporte no
-- está en la fila: hay que resolverlo por el indicador.
-- ------------------------------------------------------------
create or replace function public.impedir_reporte_en_anio_cerrado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  anio int;
begin
  if tg_table_name = 'progress_updates' then
    select c.year into anio
    from public.area_contributions c
    where c.id = new.contribution_id;
  else
    select o.year into anio
    from public.area_own_indicators o
    where o.id = new.indicator_id;
  end if;

  if exists (select 1 from public.plan_years y where y.year = anio and y.status = 'cerrado') then
    raise exception 'El año % está cerrado: ya no se puede reportar sobre él.', anio;
  end if;

  return new;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'tr_bloquea_anio_cerrado_contrib') then
    create trigger tr_bloquea_anio_cerrado_contrib
      before insert or update on public.progress_updates
      for each row execute function public.impedir_reporte_en_anio_cerrado();
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'tr_bloquea_anio_cerrado_own') then
    create trigger tr_bloquea_anio_cerrado_own
      before insert or update on public.area_own_updates
      for each row execute function public.impedir_reporte_en_anio_cerrado();
  end if;
end $$;

-- ------------------------------------------------------------
-- Herencia al año siguiente.
--
-- Copia objetivos y asignaciones. `copiar_metas` decide si las metas
-- viajan o quedan en blanco para que cada área las redefina.
-- Es idempotente: si el año destino ya tiene datos, no duplica.
-- ------------------------------------------------------------
create or replace function public.abrir_anio(
  _origen int,
  _destino int,
  _copiar_metas boolean default true,
  _objetivos uuid[] default null   -- null = todos
)
returns table (objetivos_creados int, asignaciones_creadas int, propios_creados int)
language plpgsql
security definer
set search_path = public
as $$
declare
  n_obj int := 0;
  n_asig int := 0;
  n_prop int := 0;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede abrir un año';
  end if;

  insert into public.plan_years (year, status) values (_destino, 'abierto')
  on conflict (year) do nothing;

  -- Objetivos macro, guardando de dónde vino cada uno.
  with copiados as (
    insert into public.macro_challenges
      (area_responsable_text, reto, indicador, indicator_kind, nombre_corto,
       meta_1_value, meta_1_desc, meta_2_value, meta_2_desc, year)
    select
      m.area_responsable_text, m.reto, m.indicador, m.indicator_kind, m.nombre_corto,
      case when _copiar_metas then m.meta_1_value end,
      m.meta_1_desc,
      case when _copiar_metas then m.meta_2_value end,
      m.meta_2_desc,
      _destino
    from public.macro_challenges m
    where m.year = _origen
      and (_objetivos is null or m.id = any(_objetivos))
      and not exists (
        select 1 from public.macro_challenges d
        where d.year = _destino and d.reto = m.reto
      )
    returning id, reto
  )
  select count(*) into n_obj from copiados;

  -- Asignaciones: se reenlazan al objetivo equivalente del año nuevo,
  -- emparejando por el texto del reto.
  with pares as (
    select o.id as origen_id, d.id as destino_id
    from public.macro_challenges o
    join public.macro_challenges d on d.reto = o.reto and d.year = _destino
    where o.year = _origen
  ),
  copiadas as (
    insert into public.area_contributions
      (macro_id, area_id, reto_area, indicador_area, meta_area, meta_desc,
       unidad, responsable_id, ordinal, year, estado)
    select
      p.destino_id, c.area_id, c.reto_area, c.indicador_area,
      case when _copiar_metas then c.meta_area end,
      c.meta_desc, c.unidad, c.responsable_id, c.ordinal, _destino, 'activo'
    from public.area_contributions c
    join pares p on p.origen_id = c.macro_id
    where c.year = _origen
      and c.active
      and c.estado = 'activo'
      and not exists (
        select 1 from public.area_contributions d
        where d.year = _destino
          and d.area_id = c.area_id
          and d.indicador_area = c.indicador_area
      )
    returning id
  )
  select count(*) into n_asig from copiadas;

  -- Indicadores propios de cada área.
  with copiados as (
    insert into public.area_own_indicators
      (area_id, reto_area, indicador_area, meta_value, meta_desc,
       unidad, responsable_id, ordinal, year)
    select
      o.area_id, o.reto_area, o.indicador_area,
      case when _copiar_metas then o.meta_value end,
      o.meta_desc, o.unidad, o.responsable_id, o.ordinal, _destino
    from public.area_own_indicators o
    where o.year = _origen
      and o.active
      and not exists (
        select 1 from public.area_own_indicators d
        where d.year = _destino
          and d.area_id = o.area_id
          and d.indicador_area = o.indicador_area
      )
    returning id
  )
  select count(*) into n_prop from copiados;

  return query select n_obj, n_asig, n_prop;
end;
$$;

comment on function public.abrir_anio is
  'Hereda objetivos y asignaciones de un año al siguiente. No copia reportes ni evidencias: el año nuevo arranca en cero.';
