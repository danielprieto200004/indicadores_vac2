-- ============================================================
-- 019 · SOLO CORREOS INSTITUCIONALES
--
-- Hoy el registro es abierto: cualquiera en internet puede crear
-- una cuenta en la plataforma. El daño está contenido porque el
-- trigger `handle_new_user` asigna rol 'pending' y sin rol no se
-- ve nada — pero no hay razón para permitir la cuenta siquiera.
--
-- La comprobación va AQUÍ y no en el navegador. Un check en React
-- es un mensaje de error amable, no un candado: se salta con las
-- herramientas de desarrollador. Este trigger corre dentro de la
-- transacción que crea el usuario, así que no hay forma de esquivarlo
-- desde el cliente.
--
-- NO toca las cuentas existentes. Solo se aplica a las nuevas.
-- ============================================================

-- ------------------------------------------------------------
-- Lista de dominios, no una cadena fija en el código.
--
-- Hace falta porque el dominio institucional NO es uno solo: hay
-- una persona con `@uniminuto.edu.co`, que una comprobación literal
-- de "termina en @uniminuto.edu" dejaría por fuera.
-- ------------------------------------------------------------
create table if not exists public.dominios_permitidos (
  dominio     text primary key,
  nota        text,
  created_at  timestamptz not null default now()
);

insert into public.dominios_permitidos (dominio, nota) values
  ('uniminuto.edu',    'Dominio institucional principal'),
  ('uniminuto.edu.co', 'Variante institucional en uso — 1 cuenta activa a 2026-08')
on conflict (dominio) do nothing;

alter table public.dominios_permitidos enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='dominios_permitidos' and policyname='dominios_admin') then
    create policy dominios_admin on public.dominios_permitidos
      for all using (public.is_admin()) with check (public.is_admin());
  end if;
end $$;

comment on table public.dominios_permitidos is
  'Dominios de correo que pueden registrarse. Un admin agrega excepciones aquí sin necesidad de una migración.';

-- ------------------------------------------------------------
-- El candado.
--
-- Va BEFORE INSERT sobre auth.users, no sobre profiles: si fuera
-- sobre profiles, la cuenta de autenticación quedaría creada y solo
-- fallaría el perfil, dejando usuarios huérfanos que sí podrían
-- iniciar sesión.
-- ------------------------------------------------------------
create or replace function public.exigir_correo_institucional()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  dominio text;
begin
  dominio := lower(split_part(coalesce(new.email, ''), '@', 2));

  if dominio = '' then
    raise exception 'Se requiere un correo electrónico institucional.';
  end if;

  if not exists (
    select 1 from public.dominios_permitidos d where d.dominio = dominio
  ) then
    raise exception
      'El correo % no pertenece a un dominio institucional autorizado.', new.email
      using hint = 'Regístrate con tu cuenta @uniminuto.edu.';
  end if;

  return new;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'tr_exigir_correo_institucional') then
    create trigger tr_exigir_correo_institucional
      before insert on auth.users
      for each row execute function public.exigir_correo_institucional();
  end if;
end $$;

-- ------------------------------------------------------------
-- Las cuentas que ya existen NO se tocan.
--
-- A 2026-08 hay dos con @gmail.com, una de ellas con rol 'member'
-- (es decir, con acceso real a los datos). Revocarlas en una
-- migración sería tomar por cuenta propia una decisión que le
-- corresponde a un administrador: podría ser una cuenta de prueba
-- o podría ser alguien que quedó mal registrado.
--
-- Para revisarlas:
--   select email, role from public.profiles
--   where split_part(email, '@', 2) not in (select dominio from public.dominios_permitidos);
--
-- Y para degradar una sin borrarla:
--   update public.profiles set role = 'pending' where email = '…';
-- ------------------------------------------------------------
