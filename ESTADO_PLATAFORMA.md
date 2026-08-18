# Qué falta — verificado el 13 de agosto, actualizado el 14

Auditoría del estado real, no de memoria. Cada punto se comprobó contra el
código, la base de datos o el servidor.

---

## 1 · Bloquea salir a producción

- [ ] **Nada está subido a GitHub.** 28 commits existen solo en un disco duro.
      Si esa carpeta se pierde, se pierde todo el trabajo de estas semanas.
      *Diez minutos. Es el único riesgo irreversible que tenemos hoy.*

- [ ] **Azure sirve la plataforma vieja.** Comprobado: la URL responde 200 pero
      con el login anterior. La nueva solo existe en `localhost`.

- [x] ~~**No hay recuperación de contraseña.**~~ Hecha: `/recuperar`, con
      código de 6 dígitos en dos pasos.

- [x] ~~**No se puede editar ni retirar un indicador.**~~ Hecho: tercera
      pestaña «Corregir» en el panel de Gestión. El área corrige su texto y su
      meta; solo un admin retira, y retirar es `active = false`, nunca un
      borrado.

- [ ] **Falta editar los OBJETIVOS macro.** Se dejó por fuera a propósito.
      Es la pantalla que permitiría llenar `nombre_corto` y corregir un
      enunciado sin volver a la plataforma anterior.

---

## 2 · Importante, no bloquea

- [ ] **Nadie ha usado la plataforma de verdad.** Ningún área ha reportado un
      indicador real por ahí. Hasta que eso pase no sabemos qué se rompe.
      *Q3 cierra el 30 de septiembre: hay margen para un piloto con un área.*

- [ ] **Tres campos creados y vacíos**, que la interfaz ya pide:

      | Campo | Estado | Consecuencia mientras siga vacío |
      |---|---|---|
      | `nombre_corto` de objetivos | 0 de 5 | La app los adivina con un mapa de expresiones regulares escrito a mano. Se rompe al crear un sexto objetivo. |
      | `responsable_id` | 0 de 111 | El tablero dice «responsable sin asignar» y no puede cerrar con una acción concreta. |
      | `unidad` | 0 de 111 | Una meta de «120» no dice si son convenios, programas o personas. |

      *Es trabajo de alguien que conozca el plan, no técnico.*

- [ ] **Los colores de marca son inventados.** `#002f6c`, `#0057b8`, `#ffc72c`.
      Nunca llegó el manual de identidad. Están aislados en tres líneas al
      inicio de `globals.css`: cambiarlos es un minuto.

- [x] **Correo automático apagado** — decisión tomada. La pantalla de
      recordatorios funciona en modo manual: copiar y enviar desde la cuenta
      institucional. Automatizarlo exige un registro DNS del dominio.

---

## 3 · Deuda que conviene no olvidar

- [ ] **`/indicadores/[source]/[id]` quedó huérfana.** Al rehacer Gestión con
      panel lateral, esa página dejó de tener enlaces. Sigue funcionando por
      URL directa, pero ya nadie llega a ella. O se enlaza desde algún lado o
      se elimina.

- [ ] **`is_primary` no tiene restricción única en la base.** Encontramos un
      área con dos personas marcadas como principal. Se corrigió a mano, pero
      nada impide que vuelva a pasar.

- [ ] **El responsable de un objetivo es texto libre y no coincide con las
      áreas.** «Dirección de Currículo, Enseñanza y **Aprendizaje**» contra
      «…y **Evaluación**»; «Internacionalización Académica» contra «**Dirección
      de** Internacionalización Académica»; y «Vicerrectoría Académica», que no
      existe como área. Hoy solo se imprime, así que no rompe nada — pero no se
      puede consultar quién responde por un objetivo.

- [ ] **Verificar si `uniminuto.edu.co` es un dominio real.** Está en la lista
      de dominios que pueden registrarse porque una cuenta lo usaba, pero esa
      cuenta resultó ser un duplicado sin ningún reporte
      (`patricia.lopez.o@uniminuto.edu.co`, frente a la `.edu` que tiene 10).
      Si el dominio no existe de verdad, le estamos abriendo la puerta a uno
      que nadie controla. *Se decidió no tocar nada hasta confirmarlo con quien
      administre el correo institucional.*

- [ ] **Cuenta duplicada de Patricia López**, en observación. Se deja como está
      por ahora; si se confirma que sobra, se elimina sin pérdida.

- [ ] **La ruta de evidencias de la plataforma VIEJA no valida permisos.**
      Funciona hoy porque Supabase Storage filtra por debajo. Cuando las
      evidencias se muevan a Azure Blob —que no tiene RLS— queda abierta. La
      ruta de la plataforma nueva sí valida.

---

## 4 · Decisiones tuyas, sin fecha

- [ ] **Tu idea de la IA.** Quedó en «tengo una mejor idea, más adelante te la
      digo».

- [ ] **Cuándo y cómo se hace el corte** de la plataforma vieja a la nueva. Las
      dos comparten la misma base, así que puede ser gradual: publicar la nueva
      en una segunda dirección, dejar que un área reporte el corte de
      septiembre ahí, y mover el resto después.

- [ ] **Migración de la base a Azure SQL.** Postergada a propósito. El plan
      está escrito en `PLAN_MIGRACION_AZURE.md`.

---

## Lo que sí está terminado

Tablero · Gestión de indicadores con panel lateral · Proponer y aprobar ·
Áreas y escuelas · Reportes en PDF · Usuarios · Recordatorios · Cierre de año ·
Entrada con registro · Restricción a correos institucionales ·
8 migraciones aplicadas · Plataforma anterior desplegada en Azure y Vercel
pausado.
