# Actualizar paquetes, cupones y agenda semanal

## Publicación en el proyecto existente

Esta versión incluye el visor de imágenes, el botón compacto de añadir a inicio y las mejoras anteriores. Se entrega un solo ZIP completo para una sola publicación.

1. Extraer el ZIP.
2. En el editor SQL del proyecto Supabase que ya usa el salón, abrir y ejecutar el contenido completo de **`supabase/migrations/004_packages_coupons.sql`**. Requiere haber aplicado 003 (preparación por servicio). La migración es transaccional y se puede repetir; conserva citas, pagos, fotografías, servicios y credenciales.
3. No ejecutar otra vez `001_schema.sql` ni `seed.sql` en la base existente. No es necesario cambiar variables, PIN ni claves.
4. En el mismo proyecto de Netlify, usar **Drop new files** y subir la carpeta completa donde están `package.json` y `netlify.toml`. Publicar la nueva versión tras comprobar la vista previa. No cargar solamente `.next` ni solamente el SQL.
5. En el panel: **Más → Servicios → Editar**. Definir la cantidad y el precio real del paquete. Los servicios existentes siguen siendo de una sesión; no se inventa un precio total ni se cambia Hydra Lips automáticamente.

Para una instalación nueva, seguir el orden 001, seed, 002, 003 y 004 indicado en README.

## Configuración y reserva de paquetes

- De 1 a 12 sesiones. El precio del servicio representa el total de todas las sesiones, sin multiplicarlo por la cantidad.
- Cada sesión usa la misma duración y preparación. La preparación sigue siendo interna; la duración de atención se muestra a la clienta.
- Separación mínima configurable en días calendario de Costa Rica. Hydra Lips utiliza 15 días; no exige que sea el mismo día de la semana ni la misma hora.
- Plazo ampliado configurable hasta 365 días desde hoy, inicialmente 180. La primera sesión sigue respetando el horizonte general del salón. El selector reserva espacio de calendario para las sesiones restantes; la configuración debe permitir que quepan todas.
- La clienta elige cada fecha y horario. Cambiar una selección anterior limpia las siguientes para volver a comprobar sus intervalos.
- Antes de confirmar se muestran todas las fechas y un único total. Las condiciones del paquete requieren aceptación. El servidor las compara con la configuración actual; si cambiaron, exige revisar la reserva.
- Se guardan todas las citas o ninguna. Un horario ocupado, bloqueo o intervalo inválido revierte la operación completa. No hay reservas temporales durante la selección.
- Los reintentos de la misma confirmación no crean otro paquete. Se mantienen la protección de solapamientos, la anticipación y la duración más preparación.

## Políticas y gestión

El formulario permite copiar el texto de Hydra Lips, incluidos puntualidad, duración aproximada, tarjeta de control, pérdida por ausencia y asistencia sin niños ni acompañantes menores. La anfitriona debe revisar que el texto coincida con las reglas numéricas configuradas. El precio real y la cantidad se definen en el formulario, no en esa plantilla.

Para paquetes, la reprogramación es gratuita con 48 horas o más de anticipación y tiene un cargo de ₡5.000 con menos de 48 horas, según los valores iniciales editables del servicio. Se calcula respecto a la cita que se está cambiando, se muestra antes de confirmar y requiere aceptación expresa. No se reprograman sesiones ya iniciadas ni finalizadas. Si el horario nuevo no cumple las reglas, no se cambia la cita ni se crea un cargo. Reintentar la misma fecha confirmada no duplica el cargo.

Los cambios hechos por la anfitriona no generan cargos automáticos. Los cargos de la clienta se registran en **Pagos → Cargos por reprogramación**, con estado pendiente/pagado y método, independientemente del pago del paquete. No hay cobro en línea ni comprobación bancaria.

La cancelación mantiene el plazo general del salón (inicialmente una hora), cancela únicamente la sesión elegida y libera su horario. Las demás conservan sus fechas y todos los pagos se conservan. No genera un recargo ni devolución automática. La sesión cancelada queda en el historial; cualquier recuperación o ajuste económico se consulta con la anfitriona. Una ausencia marcada por la anfitriona consume esa sesión y no permite recuperarla ni reprogramarla.

Reprogramar valida el intervalo contra las otras sesiones que no están canceladas. No mueve fechas posteriores automáticamente. En Mis citas hay un resumen desplegable del paquete con fechas, progreso, total, descuento y condiciones guardadas; las tarjetas individuales indican qué sesión es, sin presentarlas como cobros adicionales.

## Cupones

En **Más → Promociones**, crear o editar un código de 3–30 letras, números, guion o guion bajo. Elegir descuento porcentual o monto fijo, vigencia de Costa Rica, estado y al menos un servicio permitido. No seleccionar servicios nunca equivale a aplicar a todos.

La clienta abre **¿Tienes un cupón?** en la revisión de la reserva. Ve descuento y total antes de confirmar. Se permite un cupón por reserva, sin acumulación y sin límite por teléfono. Un paquete consume un uso, no uno por sesión. El máximo total de usos es opcional; dejarlo vacío no impone límite. Los usos corresponden a reservas confirmadas y no se devuelven automáticamente al cancelar.

El monto fijo no puede producir total negativo. El porcentaje se redondea hacia abajo a colones enteros. El servidor vuelve a comprobar servicio, activación, vigencia, cupo y total al confirmar; si cambian, no sustituye silenciosamente el precio. Las reservas existentes conservan su descuento aunque el cupón cambie o venza. Los cupones no descuentan cargos de reprogramación.

## Panel semanal de la anfitriona

En Agenda aparece siempre la semana actual, de lunes a domingo, sin filtros por servicio. Cada día muestra Disponible, Sin espacios, Cerrado o Finalizado. Los estados se calculan en el servidor a partir de horarios, descansos, bloqueos, citas, preparación, anticipación mínima y plazos de reserva. Disponible significa que existe al menos un inicio válido para algún servicio activo; no garantiza que todos los servicios quepan. Tener una cita no hace que un día completo se marque ocupado.

Tocar un día abre su agenda diaria. La navegación privada de día/semana/mes continúa disponible debajo. El panel de disponibilidad permanece en la semana actual aunque se consulte otra fecha en el calendario.

Para un estado de WhatsApp o historia de Instagram: actualizar la agenda y tocar **Ver tarjeta para compartir**. Se abre una tarjeta con el nombre del estudio, las fechas de la semana y los siete estados, sin nombres, teléfonos, cantidades de citas ni motivos de bloqueos. La vista cubre el fondo privado con un color opaco para poder tomar una captura.

**Guardar imagen** descarga un PNG vertical de 1080 × 1920, con las fechas y el dominio público de la app. Se genera en el dispositivo y no se guarda en Supabase. No envía ni publica nada: la anfitriona elige la imagen en WhatsApp o Instagram. Según el navegador puede guardarse en Descargas/Archivos; también se puede tomar una captura de la tarjeta. La imagen es una fotografía del estado de la agenda en ese momento y lleva el aviso de disponibilidad sujeta a cambios. Las reservas siempre se vuelven a validar en el backend.

Generar la tarjeta desde la dirección publicada del salón: una vista previa de Netlify o la demo local mostrarán su propio dominio de prueba. Las imágenes de ejemplo incluidas en la revisión no representan la agenda real.

Esta mejora no requiere otra migración después de 004 ni nuevas variables/dependencias. Las pruebas se realizan localmente, sin crear despliegues en Netlify.

## Verificación y límites

Las pruebas se ejecutan en PostgreSQL local/PGlite y API locales. La prueba visual usa una base en memoria identificada, sin tocar la agenda local persistida ni Supabase. No se generan despliegues ni se usa la app publicada para el desarrollo. Ver evidencia en `VERIFICACION.md`.

Se conserva el acceso por teléfono solicitado anteriormente: identifica la ficha sin verificar identidad. No se añadieron pasarela, anticipos, pagos parciales ni notificaciones automáticas.
