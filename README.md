# YA Beauty Studio

Primera versión funcional de la microapp de reservas de YA Beauty Studio, Batán, Limón. Next.js 16, React, TypeScript, Tailwind y PostgreSQL/Supabase. Compatible con Netlify.

Interfaz de app adaptable a teléfono y iPad: navegación inferior, tarjetas tocables y hojas inferiores. Hasta 600 px conserva el diseño móvil; en pantallas más amplias aprovecha el ancho disponible hasta 1180 px, con columnas según el espacio y ventanas compactas. La presentación del salón está en Más → Conoce el estudio. Ver `docs/REDISENO-MOVIL.md` para el diseño original y `docs/VERIFICACION.md` para la adaptación del 28 de noviembre.

## Abrir la demo local

Requisitos: Node.js 22 o superior (recomendado 24) y npm.

```powershell
npm ci
```

En Windows, ejecutar `Iniciar-demo.ps1` desde esta carpeta. También se puede iniciar manualmente:

```powershell
$env:APP_DEMO_MODE = 'true'
npm run dev
```

Abrir http://127.0.0.1:3000. Panel en `/admin`. **Código exclusivo de demostración: `48271635`.** No es una credencial para producción.

La demo usa PostgreSQL embebido PGlite y persiste en `.data/postgres`. La agenda se inicializa vacía; el catálogo contiene los 12 servicios observados en Setmore. Las reservas realizadas en la demo son pruebas y no se envían al salón. Las fotografías se identifican como referencias de Setmore. No hay reseñas ni clientas ficticias precargadas. Las pruebas que realice el usuario se conservan en su instalación local.

## Funcionalidades

- Inicio, catálogo con filtros y búsqueda, galería y reseñas públicas.
- Imagen de referencia ampliable desde el detalle del servicio, con vista completa sin recorte, acercar/alejar y regreso al servicio. Conserva el mismo archivo y su calidad.
- Paquetes de 2–12 sesiones: selección de todas las fechas, separación mínima, preparación por sesión, un total y un pago por paquete. Condiciones guardadas al reservar; reprogramación tardía con aceptación de cargo separado y ausencia que consume la sesión.
- Cupones por porcentaje o monto fijo, servicios permitidos explícitos, vigencia y límite total opcional; sin límite por teléfono. Un cupón por reserva, aplicado al total del paquete.
- Agenda privada con disponibilidad de la semana actual sin filtros: días disponibles, sin espacios, cerrados o finalizados. Tarjeta para captura y descarga PNG vertical (1080 × 1920) para estados/historias, sin datos de clientas. Los pagos de paquetes se suman una sola vez.
- Reserva en cuatro pasos, confirmación en pantalla y precio/duración conservados.
- Disponibilidad calculada en PostgreSQL; reservas y bloqueos serializados por profesional; restricción GiST contra solapamientos.
- Preparación o descanso configurable por servicio (0–720 minutos), reservado después de la atención y conservado en cada cita. La agenda valida atención más preparación contra otras citas, bloqueos y horario de cierre.
- Mis citas: teléfono sin verificación, número recordado opcionalmente, próximas citas e historial, cancelación y reprogramación.
- Reseña pública única inmediatamente después de completar la cita.
- Panel con PIN: resumen inicial de citas y pagos, agenda diaria/semanal/mensual, citas manuales, estados, notas y ficha de clientas.
- Pagos manuales independientes de la cita; fecha, método y trazabilidad de correcciones.
- Edición de servicios y categorías, galería con subida optimizada, información y horarios del salón, bloqueos y reglas de reserva.
- Las nuevas fotos JPG, PNG o WebP se convierten en el servidor a WebP con calidad alta (92) y hasta 2000 px, sin forzarlas a 512 KB ni reducir sucesivamente su calidad. Se conserva transparencia, se corrige orientación y se retiran metadatos originales. Ver `docs/IMAGENES-OPTIMIZADAS.md`.
- Añadir y compartir: botón flotante en Inicio, Servicios y Portafolio, más un acceso en Más. Abre una ventana compacta que prioriza añadir la app al inicio, con tres pasos ilustrados por iconos y opciones de compartir en una fila secundaria. El mensaje enviado incluye indicaciones para Android y iPhone; se comparte siempre la dirección pública de Inicio.
- Foto principal editable desde Inicio del panel → Cambiar foto de Inicio o Más → Foto de Inicio; presentación breve del estudio con retrato de la anfitriona e información ampliable.
- WhatsApp con texto precargado. El envío es manual; abrir WhatsApp no marca ningún mensaje como enviado.
- PIN modificable, sesiones privadas y revocables, límites de intentos y validación en servidor.
- PWA instalable desde navegadores compatibles. Sin conexión se muestra una página informativa; nunca se reservan citas ni se almacenan datos privados en caché del service worker.

## Decisión de acceso de clientas

Por solicitud expresa del propietario, **el teléfono identifica la ficha y permite consultar y modificar sus citas sin verificación**. No es un mecanismo de autenticación: alguien que conozca el número puede consultar, cancelar, reprogramar y reseñar las citas asociadas. El sistema aplica límites de frecuencia y minimiza la respuesta, pero no afirma verificar identidad. Notas internas, correos y detalles administrativos de pagos no se exponen en esa consulta.

## Reglas iniciales

Zona `America/Costa_Rica`; lunes a viernes 18:00–22:00, sábados y domingos 10:00–19:00. Reservar al menos 3 horas antes y hasta 60 días. Inicios cada 15 minutos. Duración de atención y preparación posterior separadas por servicio; preparación inicial de 0 minutos para conservar las reservas existentes. Cancelaciones/reprogramaciones hasta 1 hora antes. Nuevos horarios de reprogramación respetan la anticipación mínima. El panel permite modificar estas reglas. Un bloqueo con citas existentes o un cambio de horario que invalida citas muestra alerta y exige resolver esas citas primero.

## Conectar Supabase

1. Crear un proyecto Supabase propio.
2. En el editor SQL, ejecutar, en orden:
   - `supabase/migrations/001_schema.sql`
   - `supabase/seed.sql` (una sola vez; inicia agenda vacía)
   - `supabase/migrations/002_storage.sql`
   - `supabase/migrations/003_service_buffer.sql`
   - `supabase/migrations/004_packages_coupons.sql`
   - `supabase/migrations/006_late_coupons.sql`
3. Configurar las variables de `.env.example` en el entorno. Usar `APP_DEMO_MODE=false`.
4. Generar un `APP_SECRET` aleatorio de al menos 32 caracteres y definir `ADMIN_INITIAL_PIN` con 8–20 dígitos. No usar el PIN de demo.
5. Iniciar sesión con el PIN inicial. Se almacena su hash scrypt con sal; no su valor original. El PIN se puede cambiar en Configuración; al cambiarlo se revocan las sesiones. Después de inicializar el administrador se puede retirar `ADMIN_INITIAL_PIN` del entorno.
6. El bucket `portfolio` admite JPG, PNG y WebP hasta 8 MB. Las subidas pasan por el servidor con sesión administrativa. Los originales de hasta 4 MiB se envían intactos para evitar doble compresión; archivos mayores se preparan con calidad alta para la subida. El servidor verifica el contenido real y guarda una copia WebP de calidad 92 y hasta 2000 px, sin ampliar ni recortar, con un techo de seguridad de 4 MiB. Los originales de nuevas subidas no se almacenan. Las fotos anteriores permanecen disponibles; para optimizarlas se deben volver a subir desde el panel.

`SUPABASE_SERVICE_ROLE_KEY` se usa exclusivamente en archivos del servidor. No utilizar prefijos `NEXT_PUBLIC_` para claves privadas. RLS está habilitada en todas las tablas. Las funciones de lectura y escritura de esta aplicación solo son ejecutables por el rol de servicio, no por `anon` ni `authenticated`. El servidor distingue las operaciones públicas solicitadas y las que exigen sesión de anfitriona.

## Desplegar en Netlify

### Flujo recomendado: GitHub + Netlify (con ahorro de créditos)

El código vive en GitHub. Para no gastar créditos de Netlify en cada cambio se usan dos ramas:

| Rama | Para qué | ¿Gasta créditos de Netlify? |
|---|---|---|
| `main` | Trabajo diario, pull requests y Dependabot. GitHub Actions (`.github/workflows/ci.yml`) ejecuta `npm ci`, `typecheck`, pruebas y compilación. | No |
| `produccion` | Lo que está publicado. Netlify compila y publica solo desde aquí. | Sí, un build por publicación |

**Publicar** (cuando `main` tenga la CI en verde y quieras sacar los cambios):

```bash
git checkout produccion && git merge --ff-only main && git push && git checkout main
```

O en GitHub: abrir un pull request de `main` hacia `produccion` y fusionarlo. Varios cambios acumulados en `main` se publican con un solo build.

Además, `netlify.toml` tiene una regla `ignore`: si desde el último build solo cambiaron `docs/`, archivos `.md` o `.github/`, Netlify omite la compilación. Para saltar un build a propósito, incluir `[skip netlify]` en el mensaje del commit.

Configuración en Netlify (una sola vez, en el proyecto existente):

1. Project configuration → Build & deploy → Continuous deployment → Branches and deploy contexts → **Configure**.
2. **Production branch:** `produccion`.
3. **Branch deploys:** *Deploy only the production branch*.
4. **Deploy Previews:** *Don't deploy pull requests*.

Las variables de entorno existentes se conservan; no crear un proyecto nuevo.

Las dependencias están fijadas a versiones exactas y `package-lock.json` está sincronizado. Dependabot propone actualizaciones una vez al mes como pull requests hacia `main`; se fusionan solo con CI en verde. Las migraciones SQL se ejecutan a mano en el SQL Editor de Supabase **antes** de publicar en `produccion` el código que las necesita.

La carga manual de ZIP descrita más abajo queda solo como alternativa de emergencia.

**Cupones después de reservar — 4 de diciembre:** si la versión de paquetes/cupones (004) ya está instalada, ejecutar **solo `supabase/migrations/006_late_coupons.sql`** en Supabase y luego publicar el ZIP completo actualizado en el mismo proyecto de Netlify. No repetir el esquema, el seed ni 004. Se conservan datos y variables. Guía de uso y actualización: `docs/CUPONES-DESPUES-DE-RESERVAR.md`.

**Adaptación a iPad — 28 de noviembre:** publicar el ZIP completo actualizado en el mismo proyecto, conservando las variables existentes. Este cambio solo ajusta la presentación: no requiere SQL, dependencias ni variables nuevas. No ejecutar de nuevo el esquema ni el seed. Se mantienen las reglas de reservas, los datos del negocio y la navegación móvil.

**Contacto actualizado el 26 de noviembre:** +506 8961 0060. En una app existente, cambiarlo en el panel → Más → Configuración → Información del salón → Teléfono y WhatsApp y guardar, o ejecutar `supabase/migrations/005_studio_phone.sql`. Esto actualiza todos los contactos del estudio porque se leen desde `salon.phone`; no hace falta volver a publicar por este cambio. El seed ya contiene el nuevo número para instalaciones nuevas. No se cambian teléfonos de clientas ni recordatorios dirigidos a ellas.

**Agenda para compartir:** esta revisión no añade SQL ni variables. Si ya está aplicada la migración 004, cargar únicamente el ZIP completo actualizado. Si todavía no se ha instalado la versión de paquetes/cupones, aplicar 004 según el paso siguiente antes de publicar. En Agenda → Ver tarjeta para compartir → Guardar imagen se obtiene el PNG; la descarga se crea en el teléfono, sin subir imágenes a Storage ni publicar mensajes automáticamente.

**Actualización actual de paquetes, cupones y semana:** si la app ya está funcionando con la migración 003, ejecutar **solo `supabase/migrations/004_packages_coupons.sql`** en su Supabase y después cargar/publicar el ZIP completo en el mismo proyecto de Netlify. No ejecutar de nuevo el esquema inicial ni el seed. No hay variables ni dependencias nuevas. Guía y reglas completas: `docs/PAQUETES-CUPONES-AGENDA.md`. La migración conserva citas, pagos, catálogo y acceso; los servicios existentes continúan con una sesión hasta que la anfitriona los configure.

Las notas siguientes corresponden a mejoras anteriores; sus indicaciones de «sin SQL» no sustituyen la migración 004 requerida por esta versión.

Guía de pantalla de inicio: ver `docs/AGREGAR-AL-INICIO.md`. Compartir un enlace no instala la app en el teléfono receptor; cada persona confirma el acceso en su navegador. Esta actualización añade instrucciones en el botón Compartir y en la invitación, conservando la calidad alta de las fotos. No requiere SQL ni nuevas variables.

Compartir y ajuste de nitidez: ver `docs/COMPARTIR-Y-CALIDAD.md`. Se publican juntos cargando la carpeta completa del ZIP en el mismo proyecto. No requieren SQL adicional ni nuevas variables.

Optimización de fotos del 23 de noviembre de 2026: cargar el ZIP completo en el mismo proyecto y publicar la nueva versión. No requiere SQL ni variables nuevas. Se aplica a las fotos que se suban mediante el botón del panel; las imágenes anteriores o los enlaces pegados manualmente no se convierten de forma retroactiva.

Corrección del 21 de noviembre de 2026: el formulario de bloqueos envía fechas con segundos y el servidor también acepta las horas sin segundos de pestañas anteriores. Para instalar esta corrección, cargar el ZIP completo en el mismo proyecto y publicar la nueva versión. No requiere SQL adicional si ya se aplicó la migración 003 del tiempo entre citas.

Si la app ya está funcionando y estás incorporando el tiempo entre citas, ejecutar solamente `supabase/migrations/003_service_buffer.sql` en Supabase **antes** de cargar el nuevo código. No repetir `001_schema.sql`, `seed.sql` ni `002_storage.sql`. Ver `docs/TIEMPO-ENTRE-CITAS.md` para los pasos de actualización.

### Paquete para el flujo de carga de archivos con compilación

Extraer el ZIP completo y cargar la carpeta que contiene directamente `package.json` y `netlify.toml` desde **Drop new files** en el proyecto existente. Este flujo debe ejecutar `npm run build`; una carga estática sin compilación no sirve para esta aplicación. Conservar las variables de entorno ya configuradas.

El paquete declara explícitamente `@netlify/plugin-nextjs` en `netlify.toml` y como dependencia de desarrollo. El registro debe mostrar la ejecución de ese adaptador, que prepara las rutas de páginas y la función de servidor para las API. Que `next build` termine correctamente no basta si se publica `.next` sin ejecutar el adaptador. Si la carga crea un Deploy Preview, comprobarlo antes de publicar la versión en producción.

### Alternativa mediante repositorio

1. Subir el código fuente a un repositorio propio, sin `.env.local`, `.data`, `.next` ni `node_modules`.
2. Importar el repositorio en Netlify. Si la carpeta de la app no está en la raíz del repositorio, seleccionarla como directorio base.
3. Usar `npm run build`, salida `.next`, Node 24. `netlify.toml` contiene los valores y activa explícitamente el adaptador OpenNext para Netlify.
4. Agregar `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_SECRET`, `ADMIN_INITIAL_PIN`, `NEXT_PUBLIC_APP_URL` y `APP_DEMO_MODE=false` como variables del entorno de producción. `NEXT_PUBLIC_APP_URL` es el dominio HTTPS final.
5. Desplegar y probar en un teléfono: reserva, búsqueda por teléfono, reprogramación, cancelación, administración, pagos, fotos y reseñas.

La demo embebida **no se activa en Netlify**, aunque se configure `APP_DEMO_MODE=true`. En producción no se utiliza el disco efímero de las funciones para guardar reservas o imágenes. Si falta configuración, la app no abre una agenda falsa: informa que debe conectarse el backend.

## Validar antes de publicar

- Confirmar el catálogo, las duraciones, precios finales y horarios con la anfitriona.
- Confirmar autorización de reutilización de las fotos tomadas como referencia de Setmore; sustituir o retirar las que no estén autorizadas. Las filas iniciales de galería no figuran como autorizadas y solo se muestran en modo demo. Las imágenes de portada/servicios deben revisarse también: están incluidas como archivos locales de referencia.
- Validar el aviso de privacidad, identificar al responsable y definir conservación y atención de solicitudes con el salón.
- Configurar respaldos en Supabase y comprobar restauración; conservar migraciones y fuente.
- Desactivar reservas en Setmore al iniciar la agenda oficial de la microapp. No hay importación ni sincronización.

## Pruebas

```powershell
npm ci
npm run typecheck
npm test
npm run build
```

Con la **demo local** abierta se pueden ejecutar pruebas HTTP de integración:

```powershell
npm run test:http
```

Estas pruebas crean citas y una reseña claramente identificadas como demostración. Se niegan a ejecutarse contra una instalación que no declare modo demo. El informe está en `docs/VERIFICACION.md`. El desarrollo se entregó con los registros de QA retirados de la agenda local.

## Recuperar el PIN administrativo

Procedimiento manual del responsable técnico: generar un PIN/hash con `node --import tsx scripts/new-admin-pin.ts`, ejecutar el SQL impreso en el editor SQL del proyecto y entregar el PIN temporal en privado a la propietaria. La operación revoca las sesiones. La anfitriona puede cambiarlo después. No guardar el código original en archivos del repositorio.

## Estructura y arquitectura

Ver `docs/ARQUITECTURA.md` para relaciones, pantallas, decisiones y etapas. `docs/FUENTES.md` distingue datos observados y contenido editorial.

No incluye pasarela de pagos, validación bancaria, facturación electrónica, múltiples sucursales, importación de Setmore ni mensajería automática.
