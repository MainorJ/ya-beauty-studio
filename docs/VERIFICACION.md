# Verificación de la primera versión

Fecha: 20 de noviembre de 2026. Entorno Windows, Node 24.22.3, Next 16.4.6, PGlite 0.5.17. Catálogo observado en Setmore. No se usaron credenciales ni datos privados del salón.

## Resultado

| Comprobación | Resultado |
|---|---|
| TypeScript estricto | Correcto |
| Compilación optimizada Next.js | Correcta; 11 páginas/recursos generados y 3 rutas API dinámicas |
| Pruebas de dominio/PostgreSQL | 18 aprobadas |
| Comprobaciones HTTP de integración | 14 aprobadas |
| Revisión visual | Escritorio y teléfono; inicio, reserva, confirmación, Mis citas y administración |

## Reglas comprobadas en PostgreSQL

1. Catálogo de 12 servicios y agenda inicialmente vacía.
2. Normalización del teléfono de Costa Rica y rechazo de formato inválido.
3. Dos reservas simultáneas: una sola cita/pago registrados.
4. Bloqueo sobre cita existente: alerta, sin cancelación automática.
5. Reprogramación conserva precio y duración originales después de editar catálogo.
6. Un teléfono que no coincide no modifica la cita.
7. Cancelación libera el espacio y conserva pago registrado e historial.
8. Bloqueo elimina disponibilidad y rechaza incluso inserción SQL directa.
9. Jornada, fecha pasada, horizonte y anticipación mínima validados.
10. Reseña inmediatamente después de completar; duplicados rechazados.
11. Límite de una hora para cambios.
12. PIN hasheado con sal y verificación correcta.
13. RLS y revocación de ejecución pública de funciones.
14. Exclusión GiST rechaza superposición SQL; rangos adyacentes permitidos.
15. Reprogramación fallida conserva la reserva original.
16. Límite de intentos compartido en base de datos.
17. Rol sin privilegios no lee citas ni ejecuta administración.
18. Cambio de PIN revoca sesiones y deja de aceptar el código anterior.

## Integración HTTP

Panel y catálogo privado protegidos; PIN incorrecto rechazado; reserva concurrente; consulta por teléfono sin notas/correos privados; precio desactualizado rechazado; reprogramación sin cuenta; cookie HttpOnly/SameSite; bloqueo ocupado; estados de pago/cita independientes; reseña pública inmediata; pago y método auditados; petición desde otro origen rechazada; subida y lectura de imagen; logout revoca acceso.

## Recorrido visual real

Desde una pantalla móvil: elegir Lifting de Pestañas → elegir día y hora → nombre/teléfono → confirmar → ver reserva → reprogramar de 18:00 a 19:00 → cambiar número e ingresar el teléfono nuevamente → recuperar cita sin autenticación → cancelar → verificar que permanece en historial. Acceso administrativo con PIN, edición del precio de Lifting de 8000 a 8100 y restauración a 8000 verificados en pantalla.

Se ajustaron el tamaño de textos, el titular móvil y el desplazamiento al cambiar de paso. Se guardaron vistas en la carpeta de entrega `vistas/`. Las capturas son de la demo local.

## Compilación en Windows

El sistema de archivos de este entorno rechazó creación concurrente de algunos directorios de salida de Next (EPERM). `scripts/build.mjs` prepara secuencialmente los directorios de rutas en Windows y `cleanDistDir` evita borrarlos en esa plataforma. No se modifica Next ni se omiten verificaciones. Linux/Netlify mantiene la limpieza predeterminada. El build final terminó con código 0.

## Alcance de la evidencia y pendientes reales

- PGlite ejecutó el esquema real de PostgreSQL y la extensión btree_gist. Su conexión única serializa solicitudes locales; se verificaron además las restricciones SQL. La prueba simultánea entre conexiones independientes de Supabase debe repetirse al conectar producción.
- No se aplicaron las migraciones a un proyecto remoto ni se desplegó en Netlify: faltan cuentas/variables del propietario. La migración de Storage es específica de Supabase y no se ejecuta en la demo.
- La agenda se inicializa vacía. Se retiraron únicamente las citas/reseñas creadas por el agente para QA. Las pruebas que realizó el usuario se conservaron.
- La autorización de imágenes, el aviso de privacidad definitivo, conservación y respaldos necesitan validación previa al lanzamiento.
- Consultar y gestionar por teléfono sin verificación es una decisión expresa del propietario, no una garantía de identidad.

## Ajustes de panel, fotografía e Inicio

Se repitieron las 18 pruebas críticas: 18/18 aprobadas. TypeScript y build de producción terminaron sin errores. En navegador móvil de 390 × 844 px se verificaron el orden servicios → inspiración → estudio, el retrato, la información ampliable y ausencia de desbordamiento horizontal.

El panel abre en Inicio; se comprobó la actualización de contador y saldo pendiente tras crear una reserva propia de QA, su fecha/hora en Próximas visitas y la apertura de su detalle. El acceso a Foto de Inicio existe en el dashboard y en Más. Se cambió la imagen mediante el formulario, se guardó, se verificó su persistencia al recargar Inicio y se restauró la imagen anterior. Se retiró únicamente la reserva propia de QA; se conservó el registro del usuario.

Verificación adicional en 320 y 360 px: sin desbordamiento horizontal. Se amplió el ajuste compacto de la portada a 380 px para separar su texto de la imagen. La compilación de producción posterior también terminó correctamente.

## Actualización: preparación o descanso por servicio

- Suite completa: **34/34 pruebas aprobadas**. Incluye las 18 originales, 15 casos adicionales de reglas y migración, y un flujo de integración de API con `NextRequest`/`NextResponse`, sesión administrativa real y PostgreSQL en memoria.
- TypeScript estricto y compilación optimizada Next.js: correctos. Se generaron 14 páginas/recursos y las tres rutas API dinámicas.
- Se validaron el tiempo guardado en el catálogo, rechazo de valores inválidos y acceso sin sesión, disponibilidad con descanso, reservas consecutivas y concurrentes, cierre, bloqueos, cambios de horario, copia original al reprogramar, liberación al cancelar y conservación del descanso al completar.
- La migración 003 se ejecutó sobre el esquema anterior con citas confirmadas/completadas, pagos, clientas, historial y administrador existentes. Conservó esos registros; repetirla conservó también un descanso configurado después de la primera ejecución.
- No se modificó la base remota ni la publicación del usuario. La actualización requiere ejecutar solamente `003_service_buffer.sql` en su Supabase antes de publicar el nuevo ZIP.
- Limitaciones de esta revisión: el entorno bloqueó la conexión HTTP al servidor local y el navegador no pudo abrir el formulario actualizado. Por ello la integración se comprobó llamando los manejadores reales de API en memoria, sin afirmar una nueva revisión visual. La comprobación adicional del empaquetado standalone para Netlify encontró un error EPERM de creación concurrente de directorios en Windows; la compilación optimizada normal sí terminó correctamente y se conserva el adaptador explícito ya utilizado en producción.

## Corrección de fechas de bloqueos — 21 de noviembre de 2026

Se reprodujo el fallo: `2026-11-25T18:00-06:00` era rechazado por la validación ISO instalada, mientras que `2026-11-25T18:00:00-06:00` era aceptado. `datetime-local` omite los segundos cuando son cero. El formulario ahora los incluye y la API normaliza el formato sin segundos de las pestañas anteriores antes de validarlo. No se interpreta la fecha en la zona del dispositivo ni se relaja la comprobación de fechas válidas o de orden del intervalo.

Suite completa: **37/37 pruebas aprobadas**, incluido el flujo real de manejadores API con sesión administrativa y PostgreSQL en memoria. Se verificaron bloqueos de horas y vacaciones de varios días, eliminación de la disponibilidad pública, desbloqueo, rechazo de visitantes, fechas imposibles, hora final anterior y alerta de citas ocupadas. TypeScript estricto aprobado. No se requiere una migración SQL adicional para esta corrección.

## Optimización de fotografías en servidor — 23 de noviembre de 2026

Se comprobaron las 37 pruebas anteriores y 8 casos nuevos de imágenes/subida: 45 casos distintos aprobados. TypeScript estricto y compilación de producción correctos. Los casos nuevos cubren PNG/JPG/WebP, proporción y dimensiones, transparencia, orientación y retirada de EXIF, presupuesto de salida de 512 KiB, archivo vacío/corrupto/excesivo, animaciones y la subida con sesión válida. La ruta real de subida se ejecutó contra Storage simulado sin red; se comprobó que solo recibe WebP optimizado, con nombre UUID y caché, y que no se guarda nada ante un rechazo.

Prueba local con una copia de la portada pública: PNG de 2.816.795 bytes → WebP de 93.388 bytes (96,68 % menos), mismas dimensiones 1200 × 1600; procesamiento de aproximadamente 1,04 segundos. Ambas copias se inspeccionaron visualmente. No se alteró la foto ni la publicación remota.

`sharp` 0.35.5 pasa de dependencia de desarrollo a dependencia de producción, conservando la versión probada. El build generó las páginas y las rutas API. El paquete continúa usando el adaptador de Next.js para Netlify. No se requiere una migración SQL para esta mejora; la prueba remota de subida debe hacerse tras publicar el ZIP con la cuenta de la anfitriona.

## Compartir estudio y revisión de nitidez

Suite completa: **54/54 pruebas aprobadas**, TypeScript estricto y compilación optimizada correctos. Se mantienen las pruebas anteriores de citas, pagos, bloqueos, tiempo de preparación y subidas. Los nuevos casos cubren el enlace público sin datos privados, URL de WhatsApp sin destinatario predefinido, menú nativo/sin soporte/denegación/cancelación, confirmación de portapapeles y preparación de archivos. Una foto sintética con mucho detalle conserva sus dimensiones y supera 512 KiB: ya no se degrada para cumplir ese presupuesto.

En navegador con la demo local se verificaron Inicio, Servicios y Portafolio con un único flotante, Reservar sin flotante y Más con su acceso específico. La hoja inferior abre desde Más, muestra WhatsApp y el enlace público seleccionable, y el clic en Copiar muestra Enlace copiado después de que la API del navegador resuelve correctamente. El portapapeles virtual de la herramienta no devolvió el contenido al leerlo posteriormente; se comprobó el contrato de escritura también con un doble de prueba. No se enviaron mensajes ni se crearon citas.

Revisión de tamaños: 320 × 740 y 390 × 844, sin desbordamiento horizontal; botón de 46 px de alto y separación de 14 px sobre la barra inferior. En 1280 × 960 el marco se mantiene en 430 px y el flotante queda dentro. Capturas locales: `outputs/vistas/compartir-inicio.jpg` y `outputs/vistas/compartir-opciones.jpg`. La anulación del viewport se retiró al finalizar.

El menú nativo depende del sistema/navegador y no se completó un envío real desde un teléfono físico. En la herramienta integrada la solicitud nativa quedó pendiente, por lo que el acceso desde Más abre las alternativas directamente. Las rutas de soporte, éxito y cancelación se probaron con la misma función de la aplicación, usando capacidades de navegador simuladas.

La nueva codificación de fotos usa calidad 92 y máximo 2000 px, sin reducción progresiva para llegar a 512 KiB. La copia de la portada pasa de 2.816.795 a 209.348 bytes, manteniendo 1200 × 1600. Las fotos habituales evitan una compresión previa del navegador; archivos grandes se preparan con calidad alta. Se mantiene el límite de seguridad de salida de 4 MiB. Esta revisión no requiere SQL ni variables nuevas y no se aplicó a la publicación remota.

## Compartir y guardar en la pantalla de inicio — 23 de noviembre de 2026

Suite completa: **57/57 pruebas aprobadas** y compilación de producción correcta. Se añadieron pruebas de selección de dispositivo, instrucciones para ambos sistemas y manifiesto con inicio público, modo standalone e iconos existentes. Se conserva la calidad 92 y el máximo de 2000 px para fotografías.

El flotante y el acceso de Más ahora abren primero la misma hoja, sin esperar la respuesta del menú nativo. La guía permite elegir Android o iPhone; el texto de invitación incluye instrucciones para ambos. Copiar enlace conserva exclusivamente la dirección pública de Inicio.

Se comprobó la hoja en navegador contra la compilación local: apertura inmediata desde el flotante, acciones de compartir, WhatsApp y copia, cambio Android/iPhone y contenido de los pasos. En 390 × 844 y 320 × 740 px no hay desbordamiento horizontal; el contenido se desplaza y el campo final de enlace permanece accesible. Se retiró la anulación de viewport al terminar. Capturas: `outputs/vistas/guardar-en-inicio-android.jpg` y `outputs/vistas/guardar-en-inicio-iphone.jpg`.

No se enviaron mensajes, no se instaló la app en un teléfono físico y no se modificó producción. La instalación real requiere que cada persona confirme los controles de su navegador. Las instrucciones se contrastaron con la documentación oficial de Apple y Chrome; sus textos pueden variar según versión e idioma. La actualización no requiere SQL ni variables nuevas.

## Ventana compacta con prioridad a Añadir a inicio

La ventana usa una variante propia de Modal, sin cambiar la presentación de reservas ni administración. El flotante dice Añadir a inicio y Más muestra Añadir y compartir. La guía aparece primero, con tres pasos numerados e iconos de navegador, menú/compartir y añadir; la ayuda extra se despliega. Enviar, WhatsApp y Copiar ocupan una fila inferior siempre disponible. El campo de copia manual aparece si falla el portapapeles.

Se aprobaron las 57 pruebas completas; tras ajustar la redacción final, las tres de instalación se repitieron correctamente. La compilación de producción, incluido TypeScript, terminó sin errores. La calidad de fotografías, las dependencias, la agenda y la base de datos no cambian.

En navegador local de 390 × 844 px se midió la ventana Android en aproximadamente 362 × 510 px, sin desplazamiento interno inicial. En 320 × 740 px la guía iPhone mide 292 × 548 px y tampoco necesita desplazamiento inicial. No hay desbordamiento horizontal; los controles de cerrar, selección y ayuda miden 44 px de alto y compartir mide 64 px. Se comprobaron cambio de dispositivo, ayuda desplegable, copia con confirmación y apertura desde Más. Se retiró la anulación del viewport y se detuvo el servidor al finalizar. Capturas: `outputs/vistas/anadir-inicio-compacto-android.jpg` y `outputs/vistas/anadir-inicio-compacto-iphone.jpg`.

No se realizó instalación física, envío real ni publicación remota. El ZIP completo conserva el adaptador Next.js de Netlify y no requiere SQL ni variables nuevas.

## Imagen de referencia ampliable desde el servicio

El detalle del servicio permite tocar la imagen para verla completa, sin recorte, en el mismo diálogo. El visor dispone de Acercar/Alejar (2×), desplazamiento interno para explorar la fotografía y Volver. Cerrar o Escape desde la foto devuelve al detalle. El foco entra en el visor y regresa al botón de imagen al volver. No se abren pestañas ni se vuelve a comprimir el archivo; se conserva la fuente existente.

Compilación de producción y TypeScript correctos. Se verificó la compilación local con Hydra Lips en 390 × 844 y 320 × 740: imagen completa, acercar/alejar, dimensiones duplicadas con desplazamiento limitado al visor, regreso, Escape y cierre del detalle. No hay desbordamiento horizontal de la página; los controles del visor miden 46 px de alto. El viewport de prueba se restableció y el servidor local se detuvo. Captura: `outputs/vistas/servicio-imagen-ampliada.jpg`.

No se añadieron pruebas unitarias que repitan el marcado de esta mejora visual. No se modificaron reglas de agenda, pagos, políticas ni SQL. Los paquetes de sesiones y cupones permanecen en análisis y no están incluidos como funciones implementadas. No se visitó la app publicada ni se crearon despliegues en Netlify durante esta comprobación.

## Paquetes, cupones y agenda semanal — 23 de noviembre de 2026

Esta sección sustituye el estado anterior de «en análisis»: las tres funciones están implementadas. Se aprobaron **81/81 pruebas completas**, TypeScript estricto y compilación optimizada de producción. Los 24 casos nuevos incluyen integración con los manejadores reales de API, condiciones y precios guardados, reserva transaccional completa, intervalo, conflicto posterior, horizonte ampliado, cupón por servicio, vigencia, descuento fijo/porcentaje, total no negativo, cambio de descuento antes de confirmar, último uso concurrente, reintento idempotente, pago único, recargo con aceptación, recargo separado, ausencia, cancelación parcial, RLS y migración desde 003 y repetida. Las pruebas de fechas, preparación, imágenes, PIN y pagos anteriores siguen aprobadas.

Se utilizó un servidor Next.js de producción local con PostgreSQL/PGlite en memoria, precargado mediante `work/qa-packages-preload.mjs` fuera del paquete entregable. La base persistida `.data/postgres` y Supabase remoto no se usaron. No se modificaron el seed ni las fotos reales. Los servicios, clientas y cupones de esta prueba visual están identificados como pruebas locales y desaparecen al detener el proceso.

En navegador móvil se verificaron: panel semanal completo con siete tarjetas de lunes a domingo; días con citas y bloqueos; apertura de la agenda de un día, semana siguiente y regreso a la actual; acceso a Promociones desde Más; rechazo de cupón sin servicio seleccionado y creación de LOCAL15 con un único servicio; guardado de servicio con tres sesiones, 15 días, 48 horas y ₡5.000; cierre de sesión administrativa y reserva como clienta. El selector propuso 24 de noviembre, 9 y 24 de diciembre, respetando 15 días. LOCAL15 descontó ₡9.000 de un paquete ficticio de ₡60.000; la confirmación y Mis citas mostraron las tres sesiones y un total de ₡51.000.

Se verificó una reprogramación de la primera sesión con menos de 48 horas: la confirmación permanecía desactivada sin aceptar el cargo, y al aceptar se guardó un cargo independiente de ₡5.000. La clienta vio ese pendiente. En el panel aparecieron dos paquetes (el previo de prueba y el recién reservado), total pendiente ₡116.000: ₡60.000 + ₡51.000 + ₡5.000, sin multiplicarlos por las seis citas. Marcar el cargo como pagado movió ₡5.000 a registrados y dejó ₡111.000 pendientes. No se realizó ningún cobro real.

En la compilación final se corrigió el espacio del encabezado semanal, se añadió la descripción del acceso a promociones y se eligió la primera sesión activa como representante del pago. La suite de 81 casos y el build se repitieron correctamente después de esos cambios. La confirmación mantiene su éxito y las fechas si falla la consulta posterior de historial; utiliza el total devuelto por el servidor como respaldo.

Revisión final en 390 × 844 y 320 × 740: documento y marco sin desbordamiento horizontal; las tarjetas semanales midieron al menos 58 × 94 px en el tamaño menor. Promociones y los siete días permanecen navegables. Capturas locales: `outputs/vistas/agenda-semanal-paquetes.jpg`, `outputs/vistas/cupones-panel-320.jpg` y `outputs/vistas/paquete-confirmado-cupon.jpg`. Se restableció el viewport y se detuvo el servidor.

Se requiere ejecutar **solo la migración 004** sobre una instalación que ya tiene 003, y después publicar el ZIP completo. Se conservan el adaptador Next.js de Netlify, dependencias y variables. No se hizo despliegue ni tráfico de prueba a la app publicada en Netlify. No se certificó en un teléfono físico ni contra Supabase remoto; las operaciones de base se probaron en PostgreSQL local/PGlite. Ver `PAQUETES-CUPONES-AGENDA.md` para configuración y publicación.

## Disponibilidad semanal para estados e historias

El panel semanal cambia de enfoque: siempre muestra la semana actual y estados Disponible, Sin espacios, Cerrado o Finalizado. No usa filtros ni cuenta citas como sustituto de disponibilidad. La API administrativa calcula los estados en el servidor sin llamadas adicionales a Netlify/Supabase: utiliza los datos de la misma lectura administrativa y comprueba horarios, intervalos de inicio, anticipación, servicios activos, duración más preparación, citas, bloqueos y plazos para la primera sesión de paquetes. Disponible significa que algún servicio tiene un inicio válido. Los horarios siguen sujetos a la validación transaccional al reservar.

La tarjeta de compartir recibe únicamente nombre público del estudio, siete fechas/estados y origen público de la app. La vista cubre el fondo administrativo con un color opaco. Exporta PNG de 1080 × 1920 en el navegador; no carga imágenes en Storage ni envía mensajes. El botón admite una captura como alternativa al archivo descargado.

Suite completa: **89/89 pruebas aprobadas**. Los ocho casos nuevos cubren una cita parcial sin marcar todo el día ocupado, preparación que impide que quepa otro servicio, estados de cita que liberan o conservan el intervalo, jornada llena, descanso, bloqueos contiguos, anticipación, días pasados, plazos de paquetes y aislamiento de datos en el SVG exportable. La prueba real de API compara los días futuros con `available_slots` de PostgreSQL. TypeScript y compilación optimizada correctos. Tras aumentar el tamaño del texto del arte, se repitieron los diez casos de agenda/tarjeta y la compilación sin fallos.

Prueba visual contra una base PGlite en memoria (sin usar la agenda persistida ni Supabase): miércoles con una cita sigue Disponible; jueves con bloqueo de jornada completa aparece Cerrado; viernes con toda su jornada reservada aparece Sin espacios. Se abrió la vista de compartir, se descargó realmente el PNG y se comprobó su formato/dimensiones 1080 × 1920. Los nombres y motivos privados de prueba no aparecen en la imagen ni en su SVG. La revisión final se realizó en 390 × 844 y 320 × 740 px, sin desbordamiento horizontal; botón Guardar imagen de 48 px. Se restableció el viewport y se detuvo el servidor propio al finalizar.

Capturas: `outputs/vistas/tarjeta-semanal-vista.jpg` y archivo descargado `outputs/vistas/EJEMPLO-LOCAL-disponibilidad-semanal.png`. Son datos locales ilustrativos y el dominio visible es localhost, no una disponibilidad certificada del salón. No se publicó nada en Netlify ni en redes sociales. El guardado directo en la galería de un teléfono físico no se comprobó: cada navegador gestiona la descarga en su carpeta de archivos.

Esta revisión no modifica SQL, dependencias, variables, PIN, pagos, cupones, sesiones ni calidad de imágenes. Si 004 ya está aplicada, solo se publica el nuevo ZIP completo; si aún no lo está, se aplica 004 como parte de la actualización acumulada anterior.

## Teléfono del estudio — 26 de noviembre de 2026

Nuevo contacto indicado por el propietario: **+506 8961 0060**. Se actualizó el seed y la referencia documental del negocio. Todas las rutas de contacto público (Más, Conoce el estudio, catálogo, privacidad y consultas sobre citas) usan `salon.phone`; los recordatorios de la anfitriona usan el teléfono de cada clienta y se conservan.

Se preparó `005_studio_phone.sql`, limitado al teléfono del salón identificado, como alternativa a guardarlo desde Configuración. Se ejecutó dos veces en una base PGlite en memoria que contenía una cita y una clienta: el contacto del salón cambió al valor solicitado, las citas/pagos y la ficha de clienta permanecieron iguales. Se comprobó también el número inicial de una instalación nueva, su normalización y la URL de WhatsApp. La búsqueda en código, documentación y assets de texto no encontró el contacto anterior. No se creó una suite nueva ni se repitió el build porque no cambia el código ejecutable de la interfaz/API.

La modificación del proyecto no cambia por sí sola el contacto de una base Supabase existente. Para esa app, basta guardar el teléfono en Más → Configuración → Información del salón → Teléfono y WhatsApp, o ejecutar el SQL 005; no requiere publicar de nuevo en Netlify. Esta validación local no acredita una modificación de la base remota.

## Diseño adaptable a iPad — 28 de noviembre de 2026

El límite de 430 px se sustituye, solo por encima de 600 px, por un lienzo adaptable de hasta 1180 px. En tabletas ocupa todo el ancho y alto disponible; en pantallas desde 1280 px se presenta centrado con margen y esquinas redondeadas. No se usa detección de dispositivo: la app se adapta también a ventanas de multitarea. `mobile.css` se conserva sin modificaciones; `tablet.css` solo contiene reglas dentro de media queries desde 601 px.

Desde 768 px, servicios y opiniones usan dos columnas, el portafolio tres, los indicadores administrativos cuatro y la disponibilidad semanal siete. Desde 960 px, la portada comparte fila con las categorías, el dashboard distribuye sus paneles en dos columnas y la reserva sitúa el resumen al lado del calendario. Se mantiene la navegación inferior con cinco opciones. Los formularios y detalles usan hojas compactas de hasta 640 px; las ventanas de instalación y tarjeta semanal conservan sus límites propios. Se respetan las zonas seguras del dispositivo.

Compilación optimizada limpia y TypeScript correctos. Comprobación en navegador contra la demo local: inicio en 820 × 1180 y 1180 × 820, marco de 820/1180 px sin desbordamiento horizontal, portada de 320/300 px de alto; teléfono de 390 × 844 con marco de 390 px, servicios en una columna y navegación inferior de 82 px. Agenda en 820 px con los siete días en una fila; en 360 × 780 conserva cuatro columnas y no tiene desbordamiento horizontal. Se comprobó también la transición alrededor de 601 px. Se abrieron detalles de servicio, selección de fecha/hora, paso de datos de reserva, panel administrativo, semana de agenda y formulario de bloqueo; no se guardaron reservas ni bloqueos para esta verificación. Hoja de servicio de 640 px sin desbordamiento interno horizontal. Las primeras comprobaciones se realizaron antes del ajuste final de altura de portada; inicio, detalles y agenda se revisaron de nuevo tras una compilación limpia.

Capturas locales con datos de demostración: `outputs/vistas/ipad-inicio-vertical.jpg`, `ipad-inicio-horizontal.jpg`, `ipad-agenda-vertical.jpg` y `telefono-inicio-adaptable.jpg`. Son tamaños de viewport de prueba, no una certificación en Safari ni una instalación física en iPad. Se restableció el viewport al terminar. No se accedió a la agenda real ni se ejecutaron builds o despliegues en Netlify.

No se cambian las funciones de reservas, pagos, cupones, sesiones, datos, calidad de imágenes, dependencias ni variables. No requiere migración SQL. Para una app ya actualizada a paquetes/cupones, publicar el ZIP completo en el mismo proyecto manteniendo su configuración. No volver a ejecutar el seed.

## Cupones posteriores y citas manuales — 4 de diciembre de 2026

La clienta puede revisar y confirmar un cupón desde Mis citas después de reservar. La anfitriona puede aplicarlo al registrar una cita o desde el detalle de una reserva existente. El precio original guardado, el total del paquete, el único pago pendiente, las sesiones y el historial se actualizan transaccionalmente. El cupón no cambia fechas ni duración ni preparación. Se conserva un solo cupón por reserva y la cotización no consume usos. No se alteran pagos ya pagados ni servicios o paquetes comenzados.

Se añadió `006_late_coupons.sql` sin reemplazar los archivos de migraciones anteriores: extiende las proyecciones, guarda detalles del descuento en el historial y protege permisos y límites al confirmar. Instalación sobre 004: ejecutar solo 006 y luego publicar la interfaz nueva. Las citas anteriores a los paquetes también conservan su pago e identificador cuando reciben un descuento. Guía completa: `CUPONES-DESPUES-DE-RESERVAR.md`.

Suite completa **99/99** aprobada: nueve pruebas SQL y una de API nuevas, más las 89 existentes. Incluyen teléfono incorrecto o ausente, total manipulado, precio de catálogo modificado, servicio inactivo tras reservar, vigencia/activación/aplicabilidad, último uso compartido entre reserva nueva y descuento posterior, doble confirmación, acumulación, importes fijos, paquetes y pago único, estados de cita/pago, migración repetible desde 004 y conservación de citas sin `booking_id`. Las funciones nuevas no son ejecutables por los roles públicos. Compilación limpia optimizada y TypeScript correctos. Después de las pruebas se redujo el contenido repetido en la hoja móvil y se corrigió el envío implícito de los botones del calendario; se volvió a compilar y se verificaron ambos cambios en navegador.

Prueba visual local con PGlite exclusivamente en memoria, sin abrir la agenda real: en 390 × 844 px la clienta aplicó PRUEBA10 a un paquete ya agendado, pasando de ₡60 000 a ₡54 000; todas sus sesiones mostraron el cupón y desapareció la opción de volver a aplicarlo. La hoja final mide aproximadamente 390 × 650 px, no desborda horizontalmente y Confirmar descuento queda visible, con 48 px de alto. En 820 × 1180 px la anfitriona validó y guardó una cita manual de ₡13 000 con total ₡11 700. Se probó primero un código inválido con mensaje comprensible. También aplicó el cupón a una cita existente y se comprobó el historial «Cupón aplicado · Anfitriona» con ambos totales.

La corrección del calendario se comprobó completando nombre y teléfono antes de elegir fecha y hora: el formulario permaneció abierto y la cita se guardó únicamente al pulsar Registrar cita. Todos los controles internos del selector tienen `type="button"`. No hubo desbordamiento horizontal en la hoja administrativa ni en el marco. La cita previamente pagada no ofrecía aplicar cupón; las pruebas SQL/API confirman el rechazo en servidor.

Capturas locales ficticias: `outputs/vistas/cupon-despues-de-reservar-movil.jpg` y `outputs/vistas/cupon-cita-manual-ipad.jpg`. Se restableció el viewport al terminar. No se modificó Supabase real ni se ejecutaron builds o publicaciones en Netlify. No se certificó en un iPad físico/Safari. Se conserva la adaptación a iPad, el contacto del salón, las imágenes de calidad alta y el resto del proyecto. No hay dependencias ni variables nuevas.
