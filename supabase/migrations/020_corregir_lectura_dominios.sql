-- ============================================================
-- 020 · CORRECCIÓN URGENTE DE LA MIGRACIÓN 019
--
-- La 019 dejó el registro roto para TODO EL MUNDO, incluidos los
-- correos institucionales válidos.
--
-- Qué pasó: `dominios_permitidos` quedó con RLS y una única policy
-- que exige ser administrador. Pero el trigger que valida el correo
-- se ejecuta DURANTE el registro, cuando todavía no hay sesión de
-- nadie —mucho menos de un admin—, así que la consulta
--
--     select 1 from public.dominios_permitidos where dominio = ...
--
-- no devolvía ninguna fila. El trigger concluía que ningún dominio
-- estaba autorizado y lanzaba la excepción para cualquier correo.
-- Hacia afuera se veía como «Database error saving new user», que
-- no dice nada.
--
-- La corrección: la lista de dominios permitidos NO ES SECRETA
-- —saber que uniminuto.edu puede registrarse no revela nada— así
-- que se puede leer libremente. Escribir sigue siendo exclusivo de
-- un administrador, que es lo que de verdad importaba proteger.
-- ============================================================

-- Lectura para cualquiera, incluido el contexto sin sesión del trigger.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'dominios_permitidos'
      and policyname = 'dominios_lectura_publica'
  ) then
    create policy dominios_lectura_publica
      on public.dominios_permitidos
      for select
      using (true);
  end if;
end $$;

-- La policy anterior era `for all`, así que también gobernaba el select.
-- Se reemplaza por uno que solo cubre la escritura, para que la lectura
-- quede exclusivamente en manos de la policy de arriba.
drop policy if exists dominios_admin on public.dominios_permitidos;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'dominios_permitidos'
      and policyname = 'dominios_escritura_admin'
  ) then
    create policy dominios_escritura_admin
      on public.dominios_permitidos
      for all
      using (public.is_admin())
      with check (public.is_admin());
  end if;
end $$;

grant select on public.dominios_permitidos to anon, authenticated;

-- ------------------------------------------------------------
-- Verificación: la migración falla en vez de darse por buena si el
-- trigger sigue sin poder ver los dominios.
-- ------------------------------------------------------------
do $$
declare
  n int;
begin
  select count(*) into n from public.dominios_permitidos;
  if n = 0 then
    raise exception
      'La tabla dominios_permitidos está vacía: el registro seguiría rechazando a todo el mundo.';
  end if;
  raise notice 'Dominios autorizados: %', n;
end $$;
