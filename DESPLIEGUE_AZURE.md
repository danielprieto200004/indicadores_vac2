# Despliegue en Azure App Service

Mueve la aplicación de Vercel a Azure **dejando la base de datos en Supabase**.
Son dos migraciones distintas y esta es solo la primera; la de datos a SQL Server
va en `PLAN_MIGRACION_AZURE.md` y no depende de esta.

## Qué se mueve y qué no

| | Antes | Después |
|---|---|---|
| Aplicación | Vercel | **Azure App Service** |
| Base de datos | Supabase Postgres | Supabase Postgres *(sin cambio)* |
| Autenticación | Supabase Auth | Supabase Auth *(sin cambio)* |
| Evidencias | Supabase Storage | Supabase Storage *(sin cambio)* |
| Dominio | `*.vercel.app` | dominio institucional |

Como la base no se toca, **esta migración es reversible**: si algo sale mal, se
reapunta el DNS a Vercel y todo sigue funcionando. Conviene no borrar el proyecto
de Vercel hasta llevar un par de semanas estables en Azure.

---

## 1. Crear los recursos

Elige la región **más cercana a donde está el proyecto de Supabase** (se ve en
Settings → General del panel). Cada página que se pinta consulta la base varias
veces; si la aplicación queda en Europa y la base en Estados Unidos, esos viajes
de ida y vuelta se notan en cada carga. Para un proyecto en `us-east-1`, la
región de Azure es `eastus`.

```bash
GRUPO=rg-indicadores-vac
REGION=eastus              # ajustar a la región de Supabase
PLAN=asp-indicadores-vac
APP=indicadores-vac        # el nombre viaja en la URL: indicadores-vac.azurewebsites.net

az group create --name $GRUPO --location $REGION

# B1 es el escalón más bajo que permite Always On, dominio propio y
# certificado gratuito. Sin Always On la aplicación se duerme y el primer
# usuario de la mañana espera varios segundos.
az appservice plan create \
  --name $PLAN --resource-group $GRUPO \
  --is-linux --sku B1

az webapp create \
  --name $APP --resource-group $GRUPO --plan $PLAN \
  --runtime "NODE:22-lts"
```

## 2. Configurar la aplicación

```bash
az webapp config set --name $APP --resource-group $GRUPO \
  --startup-file "node server.js" \
  --always-on true

az webapp config appsettings set --name $APP --resource-group $GRUPO --settings \
  SUPABASE_SERVICE_ROLE_KEY="<la clave de servicio>" \
  NEXT_PUBLIC_APP_NAME="Indicadores VAC" \
  HOSTNAME="0.0.0.0" \
  SCM_DO_BUILD_DURING_DEPLOYMENT=false
```

Dos de esas líneas parecen ruido y no lo son:

- **`HOSTNAME=0.0.0.0`** — el `server.js` que genera Next se enlaza a la
  dirección que encuentre en `HOSTNAME`. Los contenedores de App Service ya
  traen esa variable con el nombre del contenedor, y sin este ajuste el
  servidor arranca escuchando en una dirección a la que nadie llega: la
  aplicación "funciona" en los logs pero el navegador da 502.
- **`SCM_DO_BUILD_DURING_DEPLOYMENT=false`** — le dice a Azure que no intente
  compilar. Ya viene compilado desde GitHub Actions; si Azure lo reintenta,
  falla por no tener las dependencias de desarrollo.
El puerto no aparece porque no hace falta: App Service inyecta `PORT` y
`server.js` lo respeta. (`WEBSITES_PORT` es para contenedores propios, no para
el runtime de Node — ponerlo aquí solo confunde.)

> **`SUPABASE_SERVICE_ROLE_KEY` se pone aquí y en ningún otro lado.** Salta el
> RLS de Postgres por diseño: quien la tenga puede leer y borrar cualquier fila
> de la plataforma. No va en el repositorio, no va en el workflow, no va en una
> variable `NEXT_PUBLIC_*`. Cuando el proyecto tenga Key Vault, este es el
> primer secreto que debería mudarse allí.

## 3. Conectar GitHub Actions

El workflow ya está en `.github/workflows/azure-deploy.yml`. Falta darle
credenciales y decirle a qué aplicación desplegar.

```bash
az webapp deployment list-publishing-profiles \
  --name $APP --resource-group $GRUPO --xml
```

En **Settings → Secrets and variables → Actions** del repositorio:

| Nombre | Tipo | Valor |
|---|---|---|
| `AZURE_WEBAPP_PUBLISH_PROFILE` | Secret | el XML completo del comando anterior |
| `NEXT_PUBLIC_SUPABASE_URL` | Secret | `https://….supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Secret | la clave anónima |
| `AZURE_WEBAPP_NAME` | Variable | `indicadores-vac` |
| `NEXT_PUBLIC_APP_NAME` | Variable | `Indicadores VAC` |

Las dos `NEXT_PUBLIC_*` **tienen que estar en GitHub, no solo en Azure**: Next
las incrusta en el paquete del navegador al compilar. Ponerlas únicamente en la
configuración de App Service produce una aplicación que arranca bien y falla al
iniciar sesión, porque el navegador no sabe a qué Supabase hablar. Es el error
más común de esta migración.

No son secretas en sentido estricto — cualquiera las ve en el navegador — pero
se guardan como secrets para no dejar la URL del proyecto en el repositorio.

> **Si la organización tiene deshabilitada la autenticación básica de SCM**
> (política frecuente), el perfil de publicación no sirve y hay que pasar a
> OIDC: se crea un registro de aplicación con credencial federada, se cambia
> `publish-profile` por `azure/login@v2` con `client-id`, `tenant-id` y
> `subscription-id`, y se agrega `permissions: id-token: write` al job. Es más
> seguro de todos modos, porque elimina el secreto de larga vida.

## 4. Avisarle a Supabase del dominio nuevo

**Este paso se olvida y rompe el inicio de sesión.** En el panel de Supabase,
Authentication → URL Configuration:

- **Site URL** → el dominio definitivo
- **Redirect URLs** → agregar el dominio de Azure *y dejar el de Vercel* hasta
  terminar el corte

Sin esto, la recuperación de contraseña por código y cualquier enlace de correo
siguen devolviendo al usuario a Vercel.

## 5. Dominio propio

```bash
az webapp config hostname add --webapp-name $APP --resource-group $GRUPO \
  --hostname indicadores.uniminuto.edu

az webapp config ssl create --name $APP --resource-group $GRUPO \
  --hostname indicadores.uniminuto.edu     # certificado gratuito administrado
```

Requiere que TI cree el `CNAME` y el registro `asuid` de verificación. Es el
paso con más tiempo de espera del proceso, así que conviene pedirlo temprano.

---

## Lista de verificación del corte

- [ ] El workflow termina en verde
- [ ] Carga `https://<app>.azurewebsites.net/login` **con estilos** — si sale sin
      formato, falló el copiado de `.next/static` en el paso "Armar el paquete"
- [ ] Se puede iniciar sesión
- [ ] El tablero muestra los 118 indicadores
- [ ] Se descarga una evidencia desde `/app/evidence/...`
- [ ] Se genera el PDF en `/api/reporte/pdf` — es lo más pesado que corre el
      servidor y lo primero que sufriría en el escalón B1
- [ ] Recuperación de contraseña: llega el correo y el código funciona
- [ ] Dominio propio con certificado válido
- [ ] Vercel sigue en pie por si hay que devolverse

## Lo que conviene tener presente

**El escalón B1 es modesto.** Un solo núcleo y 1.75 GB. Para once áreas
reportando alcanza, salvo en la semana de cierre trimestral, cuando todos entran
a la vez y además se generan PDFs. Si esa semana se ve lento, subir a P0v3 es un
comando y no requiere redesplegar.

**Los logs no salen solos.** Vercel los mostraba sin configurar nada; en Azure
hay que habilitarlos:

```bash
az webapp log config --name $APP --resource-group $GRUPO \
  --application-logging filesystem --level information
az webapp log tail --name $APP --resource-group $GRUPO
```

**`/app/evidence/[...path]` sigue sin autorización propia.** Hoy no es un
problema porque quien manda es el RLS de Supabase Storage. Pero cuando las
evidencias pasen a Azure Blob —que no tiene RLS— esa ruta queda abierta. Está
anotado en el plan de migración de datos y **hay que resolverlo antes de mover
el almacenamiento**, no después.

**La latencia a Supabase cambia.** Antes la aplicación corría en la red de
Vercel; ahora sale desde un centro de datos de Azure. Si las regiones no
coinciden, cada carga suma decenas de milisegundos por consulta, y una página
hace varias. Vale la pena medir el primer día.
