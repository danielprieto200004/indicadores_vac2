-- ============================================================
-- 021 · CORRECCIÓN: el trigger del dominio rechazaba TODO
--
-- La función de la migración 019 declaraba una variable llamada
-- `dominio` y la tabla `dominios_permitidos` tiene una columna que
-- también se llama `dominio`. En esta línea:
--
--     where d.dominio = dominio
--
-- Postgres no puede saber si el segundo `dominio` es la variable de
-- PL/pgSQL o la columna de la tabla, así que aborta con
-- «column reference "dominio" is ambiguous».
--
-- Como el error ocurría ANTES de evaluar la condición, el registro
-- fallaba SIEMPRE: con correos institucionales válidos y con externos
-- por igual. Hacia afuera se veía como «Database error saving new
-- user», que no distingue un caso del otro — y por eso la prueba con
-- un correo externo pareció confirmar que el candado funcionaba.
--
-- La corrección es renombrar la variable. Se usa el prefijo `_` para
-- que ninguna variable de esta función pueda volver a chocar con un
-- nombre de columna.
-- ============================================================

create or replace function public.exigir_correo_institucional()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _dominio text;
begin
  _dominio := lower(split_part(coalesce(new.email, ''), '@', 2));

  if _dominio = '' then
    raise exception 'Se requiere un correo electrónico institucional.';
  end if;

  if not exists (
    select 1 from public.dominios_permitidos d where d.dominio = _dominio
  ) then
    raise exception
      'El correo % no pertenece a un dominio institucional autorizado.', new.email
      using hint = 'Regístrate con tu cuenta @uniminuto.edu.';
  end if;

  return new;
end;
$$;

-- ------------------------------------------------------------
-- Verificación: la migración comprueba los DOS casos antes de darse
-- por buena. Probar solo el rechazo fue justamente lo que dejó pasar
-- este error.
-- ------------------------------------------------------------
do $$
declare
  id_prueba uuid := gen_random_uuid();
  fallo text;
begin
  -- Caso 1: un correo institucional DEBE poder crearse.
  begin
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                            email_confirmed_at, created_at, updated_at,
                            raw_app_meta_data, raw_user_meta_data)
    values (id_prueba, '00000000-0000-0000-0000-000000000000',
            'authenticated', 'authenticated',
            'verificacion.migracion021@uniminuto.edu',
            crypt('temporal', gen_salt('bf')),
            now(), now(), now(), '{"provider":"email"}'::jsonb, '{}'::jsonb);

    delete from auth.users where id = id_prueba;
  exception when others then
    raise exception 'Un correo institucional sigue siendo rechazado: %', sqlerrm;
  end;

  -- Caso 2: un correo externo NO debe poder crearse.
  fallo := null;
  begin
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                            email_confirmed_at, created_at, updated_at,
                            raw_app_meta_data, raw_user_meta_data)
    values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
            'authenticated', 'authenticated',
            'intruso.migracion021@ejemplo-externo.com',
            crypt('temporal', gen_salt('bf')),
            now(), now(), now(), '{"provider":"email"}'::jsonb, '{}'::jsonb);

    fallo := 'Un correo externo SÍ pudo registrarse: el candado no funciona';
  exception when others then
    null;  -- rechazado, que es lo correcto
  end;

  if fallo is not null then
    raise exception '%', fallo;
  end if;

  raise notice 'Verificado: institucional acepta, externo rechaza.';
end $$;
