# Rediseño móvil · YA Beauty Studio

## Dirección adoptada

Se conserva la paleta ciruela/rosa/lila, el fondo cálido, la tipografía de lectura y el serif de títulos. La interfaz se reorganiza como aplicación para teléfono, sin navegación de escritorio ni footer comercial.

En móvil usa todo el ancho y alto disponible. En pantallas grandes presenta un contenedor de 430 px centrado, con fondo exterior suave y esquinas redondeadas. El scroll pertenece a la app, con encabezado compacto y navegación inferior fija. Se respetan las zonas seguras del dispositivo y la preferencia de movimiento reducido.

## Navegación

- Clientas: Inicio · Servicios · Reservar · Mis citas · Más.
- Más: Conoce el estudio, portafolio, opiniones completas, políticas, contactos y acceso de anfitriona.
- Anfitriona: Inicio · Agenda · Clientas · Pagos · Más.
- Más de anfitriona: foto de Inicio, catálogo, galería, reseñas, configuración y cerrar sesión.

La anfitriona abre en Inicio con tarjetas de citas y pagos, la agenda de hoy y las próximas cinco visitas ordenadas por fecha. Semana muestra días apilados, sin columnas anchas. Mes permite elegir una fecha y ver sus citas; las celdas indican cantidad de citas y tienen etiquetas accesibles.

## Interacciones

Los servicios son tarjetas tocables y muestran la información completa en una hoja inferior. Las citas, cancelaciones, reprogramaciones, reseñas y formularios administrativos utilizan el mismo componente de hoja inferior, con foco nativo del diálogo, cierre explícito y bloqueo del scroll de fondo.

La reserva mantiene cuatro pasos: servicio, horario, datos y revisión. La acción para avanzar permanece sobre la navegación inferior. El correo opcional se despliega a demanda. Al volver al horario se conserva la fecha seleccionada. Las acciones mantienen sus límites y validaciones del servidor.

Los formularios de servicios despliegan descripción/fotografía cuando se necesitan. La configuración se organiza en información del salón, reglas de reserva, horarios y código privado. Todos los campos continúan en sus formularios; al guardar, un campo inválido abre la sección correspondiente.

## Contenido del salón

`/studio` reúne descripción administrable, presentación complementaria de Setmore, nombre de la profesional, horarios, dirección y contactos. No se inventan credenciales ni experiencia profesional. BB Lips se menciona en la presentación original, sin crear un servicio ni asignarle precio. `/opiniones` permite leer todas las reseñas, además de la vista resumida de Inicio.

## Conservación funcional

Se mantienen API, acceso por teléfono sin verificación, PIN administrativo, restricciones SQL, anticipación, cancelación, reprogramación, pagos, registros y datos existentes. No se crean cuentas, no se publica en un nuevo proveedor y no se importan citas.

## Verificación

- TypeScript estricto: correcto.
- Compilación de producción: aprobada, con 14 páginas/recursos generados y API dinámica.
- 18 pruebas de motor de datos: aprobadas.
- Comparación de los 11 archivos de API, dominio y SQL con el paquete original: ningún cambio.
- Recorrido visual: detalles de servicio en hoja inferior → reserva de demostración → confirmación → Mis citas → cancelación confirmada.
- Configuración desplegable y valores de reglas comprobados: 3 h, 60 días, 15 minutos y 1 h.
- Anchos comprobados en navegador: 320, 390, 430 y 1200 px. El calendario no provoca desbordamiento horizontal; en escritorio la app mide 430 px.
- En Inicio no se detectaron enlaces o botones con altura inferior a 44 px. La navegación conserva cinco accesos públicos y cuatro administrativos en todos los tamaños revisados.
- Las citas/reseñas previas del usuario se conservan. Solo se retiran los registros del agente identificados expresamente como QA.

## Ajustes de Inicio y contenido

Inicio prioriza reserva, categorías y servicios antes de la galería de inspiración. La sección Conoce tu estudio presenta una descripción breve y el retrato real de Yacjzeel, con acceso a la presentación ampliada. En /studio, Ver más sobre el estudio despliega el texto completo, horarios y ubicación sin abandonar la pantalla.

Cambiar foto de Inicio abre una hoja inferior desde el dashboard; también está disponible en Más. Permite subir una fotografía o usar una URL válida, revisar la vista previa y guardar. La vista pública se actualiza con el mismo campo hero_url existente. Configuración identifica por separado el logotipo y la foto principal.

La redacción propia de la aplicación usa tuteo, incluidos errores, metadatos y pantalla sin conexión. No se reescriben comentarios ni datos personalizados de las clientas. El script update-local-copy.ts actualiza los mensajes SQL y la política original en una demo existente; se ejecuta con la app detenida y conserva sus registros.
