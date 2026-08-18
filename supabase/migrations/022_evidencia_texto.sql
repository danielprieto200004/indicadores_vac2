-- ============================================================
-- 022 · TEXTO EXTRAÍDO DE LAS EVIDENCIAS
--
-- El asistente necesita poder leer lo que dice un archivo adjunto, no solo
-- saber que existe. Convertirlo cada vez que alguien pregunta sería absurdo:
-- el mismo PDF se procesaría veinte veces. Se convierte UNA vez, al subirlo,
-- y queda guardado.
--
-- La segunda razón para hacerlo al subir es más importante que el ahorro: si
-- la conversión falla —un PDF escaneado que es puro imagen, sin texto— se
-- sabe en ese momento y se le puede pedir a quien sube que mande el original
-- en Word. Descubrirlo seis meses después, cuando alguien pregunte, ya no
-- sirve de nada.
--
-- Se guarda en una TABLA y no como archivo .md al lado del original porque
-- el asistente lee lo que necesita en una consulta, en vez de descargar
-- archivos uno por uno del almacenamiento.
-- ============================================================

create table if not exists public.evidencia_texto (
  -- La ruta dentro del bucket `evidence`. Es la llave natural: una ruta es
  -- un archivo y un archivo tiene una sola conversión.
  ruta          text primary key,

  -- Nombre original, para poder decir de qué archivo salió el texto.
  nombre        text,

  -- El contenido en Markdown. NULL cuando la extracción no fue posible.
  markdown      text,

  -- Cuántos caracteres se extrajeron. Un PDF escaneado suele dar 0 o un
  -- puñado de caracteres basura: sirve para detectarlos.
  caracteres    int not null default 0,

  estado        text not null default 'pendiente'
                  check (estado in ('pendiente', 'listo', 'sin_texto', 'error')),

  -- Por qué falló, en palabras que pueda leer quien subió el archivo.
  motivo        text,

  extraido_en   timestamptz,
  created_at    timestamptz not null default now()
);

comment on table public.evidencia_texto is
  'Texto en Markdown extraído de cada evidencia adjunta, para que el asistente pueda leerla sin volver a procesar el archivo.';

comment on column public.evidencia_texto.estado is
  'pendiente = aún no se procesa · listo = tiene texto · sin_texto = el archivo no contiene texto extraíble (imagen, PDF escaneado) · error = falló la conversión';

create index if not exists idx_evidencia_texto_estado
  on public.evidencia_texto(estado) where estado <> 'listo';

-- ------------------------------------------------------------
-- RLS: la lectura sigue la misma regla que la evidencia original.
--
-- La ruta empieza por el identificador del área, así que se puede decidir
-- con el mismo criterio que usa la descarga de archivos: un admin ve todo,
-- un miembro solo lo de sus áreas.
-- ------------------------------------------------------------
alter table public.evidencia_texto enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='evidencia_texto' and policyname='evidencia_texto_lectura') then
    create policy evidencia_texto_lectura
      on public.evidencia_texto
      for select
      using (
        public.is_admin()
        or public.belongs_to_area(
             nullif(split_part(ruta, '/', 1), '')::uuid
           )
      );
  end if;
end $$;

-- La escritura la hace el servidor tras subir el archivo, con la sesión de
-- quien sube: por eso se permite a quien pertenezca al área de la ruta.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='evidencia_texto' and policyname='evidencia_texto_escritura') then
    create policy evidencia_texto_escritura
      on public.evidencia_texto
      for all
      using (
        public.is_admin()
        or public.belongs_to_area(nullif(split_part(ruta, '/', 1), '')::uuid)
      )
      with check (
        public.is_admin()
        or public.belongs_to_area(nullif(split_part(ruta, '/', 1), '')::uuid)
      );
  end if;
end $$;
