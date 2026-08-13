-- ============================================================
-- DIAGNÓSTICO DEL REGISTRO — una sola consulta
--
-- Cópialo COMPLETO, pégalo en el editor SQL de Supabase y dale Run.
-- El resultado sale en la tabla de siempre. Pásame esa tabla.
--
-- No deja nada creado: si la inserción de prueba funciona, el usuario
-- se elimina en la línea siguiente.
-- ============================================================

create temp table if not exists diag (paso text, resultado text);
delete from diag;

-- 1 · ¿La regla del dominio acepta un correo institucional?
insert into diag
select
  '1 · dominio permitido',
  case when exists (
    select 1 from public.dominios_permitidos d
    where d.dominio = lower(split_part('prueba.verificacion@uniminuto.edu', '@', 2))
  ) then 'SÍ — el trigger del dominio no es el problema'
    else 'NO — el trigger del dominio está rechazando correos válidos'
  end;

-- 2 · Qué triggers corren al crear un usuario
insert into diag
select
  '2 · trigger',
  t.tgname || '  →  ' || p.proname ||
  '  (' || case t.tgtype::int & 2 when 2 then 'BEFORE' else 'AFTER' end || ')'
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
where t.tgrelid = 'auth.users'::regclass
  and not t.tgisinternal;

-- 3 · El error verdadero, que la API oculta
do $$
declare
  nuevo_id uuid := gen_random_uuid();
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                            email_confirmed_at, created_at, updated_at,
                            raw_app_meta_data, raw_user_meta_data)
    values (nuevo_id, '00000000-0000-0000-0000-000000000000',
            'authenticated', 'authenticated',
            'diagnostico.temporal@uniminuto.edu',
            crypt('Prueba-1234!', gen_salt('bf')),
            now(), now(), now(),
            '{"provider":"email"}'::jsonb, '{}'::jsonb);

    delete from auth.users where id = nuevo_id;
    insert into diag values ('3 · ERROR REAL', 'NINGUNO — la inserción funcionó y se deshizo');

  exception when others then
    insert into diag values ('3 · ERROR REAL', sqlerrm || '   [SQLSTATE ' || sqlstate || ']');
  end;
end $$;

select * from diag order by paso;
