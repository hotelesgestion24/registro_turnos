# Turnos

Aplicación web instalable (PWA) para cargar y consultar turnos de conserjes y housekeeping.

- **Administradores:** cargan la programación mensual, ven el Resumen de cobertura, resuelven cambios de turno y dan de alta usuarios.
- **Empleados (conserjes y housekeeping):** ven solo sus turnos, piden cambios y ven las nuevas asignaciones.
- **Tecnología:** Next.js 14 (App Router) · Supabase (base de datos + login) · GitHub · Vercel.

## 1. Supabase (una sola vez)

1. Entrá a [supabase.com](https://supabase.com) y creá un proyecto.
2. **SQL Editor → New query**: pegá todo el contenido de `supabase/schema.sql` y ejecutalo. Crea las tablas, los permisos por fila y los códigos de turno de Niyat Urban y Xpres.
3. **Authentication → Sign In / Providers → Email**: desactivá *Allow new users to sign up*. Los usuarios los crea solo el administrador desde la aplicación (no se les envía ningún correo).
4. **Project Settings → API**: copiá `Project URL`, `anon public` y `service_role`.

### Primer administrador

1. **Authentication → Users → Add user → Create new user**: ingresá tu correo y una contraseña (marcá *Auto Confirm User*).
2. En el **SQL Editor** ejecutá (con tu correo):

```sql
insert into perfiles (id, email, apellido_nombre, rol)
select id, email, 'Tu apellido y nombre', 'admin' from auth.users where email = 'tu@correo.com';
```

A partir de ahí, el resto de los usuarios se crean desde la pestaña **Usuarios** de la aplicación.

## 2. Probar en tu computadora

```bash
npm install
cp .env.example .env.local   # completá las tres variables
npm run dev                  # http://localhost:3000
```

## 3. GitHub

```bash
git init
git add .
git commit -m "Turnos: primera versión"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/turnos-app.git
git push -u origin main
```

`.env.local` está en `.gitignore`: las claves no se suben.

## 4. Vercel

1. **Add New → Project** y elegí el repositorio.
2. En **Environment Variables** cargá:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (solo servidor; no la compartas)
3. **Deploy**. Cada `git push` a `main` publica una versión nueva.

## 5. Instalar en el celular o la computadora

- **Android / Chrome / Edge (PC):** menú del navegador → *Instalar aplicación*.
- **iPhone (Safari):** Compartir → *Agregar a pantalla de inicio*.

## Primer uso: cargar los turnos a mano

1. Ingresá como administrador: la aplicación abre directo en **Turnos**.
2. En **Usuarios**, dá de alta a cada empleado (correo, contraseña inicial, ID, grupo y color).
3. En **Turnos**, elegí hotel, grupo y mes, y completá cada celda con su código (desplegable, como en la planilla).
4. Mirá la fila **Horas del día**: en conserjes tiene que dar 24.
5. Tocá **Guardar**. Los empleados ya ven sus turnos y el **Resumen** se arma solo.

## Si algo falla en Vercel

| Síntoma | Causa más común | Solución |
|---|---|---|
| "No Production Deployment" | El repositorio está vacío o la rama no se llama `main` | Subí los archivos a `main`, o cambiá la rama en *Settings → Git → Production Branch* |
| "No Next.js version detected" | Se subió la carpeta `turnos-app` entera y el `package.json` quedó en una subcarpeta | Subí el *contenido* de la carpeta, o poné `turnos-app` en *Settings → General → Root Directory* |
| La página da error 500 o no deja ingresar | Faltan variables de entorno o tienen un nombre distinto | Revisá las tres variables en *Settings → Environment Variables* y hacé **Redeploy** |
| "Tu cuenta no tiene un perfil activo" | Falta el paso de crear el perfil del administrador (SQL) | Ejecutá el `insert into perfiles` del Paso 2 con tu correo |

## Contraseñas

El mínimo es de **4 caracteres**. Supabase exige 6 por defecto, así que a las contraseñas de 4 o 5 caracteres la aplicación les agrega un sufijo interno antes de enviarlas (la persona nunca lo escribe). Las de 6 o más se envían tal cual, así que los usuarios existentes siguen funcionando. Podés personalizar el sufijo con la variable opcional `CLAVE_SUFIJO` (ver `.env.example`); definila antes de crear usuarios con contraseñas cortas y no la cambies después. Con contraseñas tan cortas conviene que los administradores usen una más larga.

## Housekeeping que también cubre como conserje

En **Usuarios**, a una persona de housekeeping se le puede tildar «Housekeeping que también cubre turnos como conserje». Esa persona aparece además en la grilla y en el resumen de **Conserjes** (con la etiqueta «housekeeping»), y ahí se le cargan los turnos de conserje (por ejemplo, la noche). Cada persona tiene un solo turno por día: si cubre como conserje, ese día no figura como housekeeping.

Para la cobertura de 24 h solo cuentan los códigos propios de conserje; los compartidos (por ejemplo M/T/N de Xpres) no permiten saber si trabajó de housekeeping o de conserje, así que no suman. Si hace falta, se puede crear un código de conserje propio para ese caso en la tabla `codigos_turno`.

Antes de publicar esta versión, ejecutá `supabase/parche_02_mucamas_conserje.sql` en el SQL Editor de Supabase (el `schema.sql` ya lo incluye para instalaciones nuevas).

## Cómo funciona

| Pantalla | Quién | Qué hace |
|---|---|---|
| Mis turnos | Empleado | Próximo turno, calendario del mes y últimas asignaciones por cambios |
| Cambios | Empleado | Pedir cambios, aceptar o rechazar cuando un compañero pide que lo cubran |
| Resumen | Administrador | Cobertura por hora y día; cada ID con el color de la persona |
| Turnos | Administrador | Grilla mensual por hotel y grupo (igual que la planilla) |
| Cambios | Administrador | Aprobar o rechazar solicitudes y cargar cambios directos |
| Estructura | Administrador | Listado de empleados: hotel(es), activo o no, horas del mes por hotel y total; alta de empleados |
| Usuarios | Administrador | Alta, nivel de permiso, grupo, hoteles, ID, color y activación |

### Cuatro formas de registrar un cambio

1. **Solicitud:** el empleado pide y decide el administrador.
2. **Con reemplazante:** el empleado ya lo habló; el compañero debe aceptar y luego aprueba el administrador.
3. **Propuesta de la empresa:** la carga la administración en *Solicitud de cambio*; el empleado afectado la ve en *Cambios* y debe **confirmarla o rechazarla**. Solo se aplica si la confirma (la administración puede anularla).
4. **Directo:** lo carga la administración, ya acordado con el empleado, y queda aceptado.

### Reglas al aceptar un cambio (las mismas de la planilla)

- El reemplazante toma el turno original del solicitante.
- El solicitante deja libre su turno original y toma el turno cambiado, si se indicó.
- Solo en permutaciones se libera el turno del reemplazante en la fecha cambiada.
- Los turnos modificados se marcan con **borde grueso, negrita y asterisco (*)**.

### Seguridad

- Los permisos se aplican en la base de datos (RLS): un empleado no puede leer turnos ajenos aunque pidiera los datos directamente.
- La clave `service_role` solo se usa en el servidor, para crear usuarios.
- Los usuarios inactivos no pueden ingresar.

## Hoteles por empleado, Estructura y descarga a Excel

Cada empleado se asigna a uno o a los dos hoteles (en **Estructura** o en **Usuarios**). La carga de turnos y el Resumen muestran solo a quienes trabajan en el hotel elegido; si alguien ya tiene turnos cargados en un hotel, sigue apareciendo ahí aunque se le saque la asignación.

**Estructura** muestra, para el mes elegido, las horas de cada persona por hotel, el total y los días trabajados (incluye los cambios aceptados).

El botón **Descargar Excel del mes** (en *Turnos* y en *Estructura*) baja un archivo `.xlsx` con una hoja por hotel y grupo (igual que la planilla, con colores y asterisco en los turnos modificados), una hoja *Estructura* y una hoja *Cambios*. Sirve para controlar y como copia de seguridad.

Antes de publicar esta versión, ejecutá `supabase/parche_03_hoteles_y_propuestas.sql` en el SQL Editor de Supabase. Opcional: `supabase/parche_04_turnos_extendidos.sql` reemplaza los códigos MT, TN y NM de conserjes por X1, X2 y X3.

## Actualizaciones de la base de datos

Si ya ejecutaste una versión anterior de `supabase/schema.sql`, ejecutá también `supabase/parche_01_auditoria.sql` (validaciones de cambios y ajustes de seguridad). Se puede correr más de una vez.

## Códigos de turno

Se cargan desde `supabase/schema.sql` (tabla `codigos_turno`). Para agregar o cambiar uno, editá esa tabla desde Supabase (*Table Editor*).

## Configuración de turnos

La solapa **Configuración** (solo administradores) muestra, por hotel y grupo, los turnos disponibles: código, descripción, grupo, hora de entrada y horas. Se pueden editar, agregar y (si todavía no se usaron) borrar. Esos mismos turnos son los que aparecen desplegados en **Turnos** al elegir hotel y grupo. Para completar los turnos de la planilla y dejar a Zalazar Miguel solo como housekeeping, ejecutá `supabase/parche_05_configuracion_y_zalazar.sql`.

En **Estructura** se edita la función de cada persona (conserje, housekeeping, o housekeeping y conserje) y se tilda en qué hoteles trabaja. En Turnos solo aparecen las personas del hotel y grupo elegidos.

El Excel descargable incluye, además de una hoja por hotel y grupo, las hojas **Res.** (resumen de cobertura por hora, una por hotel y grupo), **Estructura** y **Cambios**.

## Solicitudes

La solapa **Solicitudes** (antes «Cambios») reúne solicitudes y avisos:

- **Tipo:** Solicitud o Aviso. **Destinatario:** uno o más usuarios (botón +).
- **Motivo:** Solicitud de Permutación de Turno (empleado), Solicitud de Reprogramación de Franco (empresa), Aviso de Emergencia (empleado) o Aviso de Reprogramación de turno (empresa).
- **Solicitud:** cada destinatario responde Aceptada o Rechazada (con observaciones). Si todos aceptan, queda Aceptada y se aplica en los turnos; si alguno rechaza, queda Rechazada.
- **Aviso:** no requiere respuesta. Cuando el destinatario abre la pantalla queda registrada la lectura y el estado pasa a Notificado. Un aviso no modifica la programación.
- El listado muestra fecha y hora, remitente, destinatarios, datos de la modificación, comentarios, Estado y Respuesta.

Para usarla ejecutá `supabase/parche_06_solicitudes.sql` en el SQL Editor de Supabase (también agrega los permisos de `empleado_hoteles` que faltaban para guardar los hoteles en Estructura).
