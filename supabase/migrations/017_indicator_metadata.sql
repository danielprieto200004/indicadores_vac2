-- ============================================================
-- 017 · METADATOS QUE LA INTERFAZ YA PIDE
--
-- El tablero nuevo muestra cosas que la base todavía no guarda y
-- que hoy se resuelven con parches en el código:
--
--   · nombre_corto  — los enunciados de los objetivos tienen 30 a 40
--     palabras y no caben en un mosaico. Hoy se traducen con una
--     tabla de expresiones regulares en `lib/objective-names.ts`,
--     que es frágil y se rompe al crear un objetivo nuevo.
--
--   · responsable   — hoy un indicador pertenece a un ÁREA, no a una
--     persona. Por eso el tablero muestra "responsable sin asignar"
--     y no puede cerrar con una acción concreta.
--
--   · unidad        — una meta de "120" no dice si son personas,
--     convenios o porcentaje.
--
--   · estado        — sin esto, un área no puede proponer un
--     indicador para un objetivo macro y esperar aprobación.
-- ============================================================

-- ------------------------------------------------------------
-- Nombre corto del objetivo macro
-- ------------------------------------------------------------
alter table public.macro_challenges
  add column if not exists nombre_corto text;

-- Backfill conservador: se deja NULL para que un administrador lo
-- escriba. Inventarlo aquí produciría nombres peores que los
-- acordados con la Vicerrectoría.
comment on column public.macro_challenges.nombre_corto is
  'Nombre de 2 a 4 palabras para mosaicos y encabezados. Si es NULL, la aplicación recorta el enunciado.';

-- ------------------------------------------------------------
-- Unidad de medida y responsable, en ambos tipos de indicador
-- ------------------------------------------------------------
alter table public.area_contributions
  add column if not exists unidad text,
  add column if not exists responsable_id uuid references public.profiles(id) on delete set null;

alter table public.area_own_indicators
  add column if not exists unidad text,
  add column if not exists responsable_id uuid references public.profiles(id) on delete set null;

create index if not exists idx_contrib_responsable on public.area_contributions(responsable_id);
create index if not exists idx_own_responsable on public.area_own_indicators(responsable_id);

comment on column public.area_contributions.unidad is
  'Qué se cuenta: estudiantes, convenios, programas, porcentaje…';

-- ------------------------------------------------------------
-- Estado de aprobación
--
-- Un área NO puede sumar indicadores a un objetivo macro por su
-- cuenta: el avance del objetivo es el promedio de sus indicadores,
-- así que agregar uno mueve una cifra institucional. El área
-- propone y un administrador aprueba.
--
-- Todo lo que existe hoy queda como 'activo': fue creado por un
-- administrador, que es justamente el flujo aprobado.
-- ------------------------------------------------------------
alter table public.area_contributions
  add column if not exists estado text not null default 'activo',
  add column if not exists propuesto_por uuid references public.profiles(id) on delete set null,
  add column if not exists propuesto_en timestamptz,
  add column if not exists revisado_por uuid references public.profiles(id) on delete set null,
  add column if not exists revisado_en timestamptz,
  add column if not exists nota_revision text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'area_contributions_estado_check') then
    alter table public.area_contributions
      add constraint area_contributions_estado_check
      check (estado in ('propuesto', 'activo', 'devuelto'));
  end if;
end $$;

create index if not exists idx_contrib_estado on public.area_contributions(estado)
  where estado <> 'activo';

comment on column public.area_contributions.estado is
  'propuesto = espera aprobación y no se puede reportar · activo = cuenta para el plan · devuelto = el admin pidió ajustes';

-- ------------------------------------------------------------
-- RLS: un área puede PROPONER (insertar en estado 'propuesto') pero
-- solo un administrador puede activar.
--
-- La policy de inserción existente (`contrib_admin_write`) sigue
-- valiendo para el admin; esta agrega el caso del área.
-- ------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='area_contributions' and policyname='contrib_area_propone') then
    create policy contrib_area_propone
      on public.area_contributions
      for insert
      with check (
        estado = 'propuesto'
        and public.belongs_to_area(area_id)
      );
  end if;
end $$;

-- Solo un administrador puede cambiar el estado. Un miembro puede
-- corregir el texto de SU propuesta mientras siga en 'propuesto'.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='area_contributions' and policyname='contrib_area_edita_su_propuesta') then
    create policy contrib_area_edita_su_propuesta
      on public.area_contributions
      for update
      using (estado in ('propuesto', 'devuelto') and public.belongs_to_area(area_id))
      with check (estado in ('propuesto', 'devuelto') and public.belongs_to_area(area_id));
  end if;
end $$;

-- ------------------------------------------------------------
-- Un indicador propuesto no se puede reportar todavía.
-- ------------------------------------------------------------
create or replace function public.contribucion_activa(_contribution_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.area_contributions c
    where c.id = _contribution_id and c.estado = 'activo'
  );
$$;
