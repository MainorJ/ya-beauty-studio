# YA Beauty Studio · arquitectura y alcance

Actualización de interfaz: ver `REDISENO-MOVIL.md`. La navegación pública ahora usa Inicio, Servicios, Reservar, Mis citas y Más; el panel usa Agenda, Clientas, Pagos y Más. Se agregan `/mas`, `/studio` y `/opiniones`, sin cambios a las reglas de datos.

## Decisiones acordadas
Una ubicación, una profesional y un servicio por cita. Agenda inicial vacía. Zona America/Costa_Rica. Horarios públicos de Setmore: lunes-viernes 18:00–22:00, sábado-domingo 10:00–19:00. Anticipación 3 h, horizonte 60 días, inicios cada 15 min. Desde la migración 003, cada servicio separa duración de atención y preparación posterior; cada cita conserva una copia de ambas y la restricción GiST protege hasta `occupied_until`. Los valores anteriores se conservan con 0 minutos de preparación adicional. Cancelar/reprogramar hasta 1 h antes. Reseñas públicas inmediatamente después de completar una cita. Pagos manuales pendiente/pagado. Catálogo y contenido administrables. Confirmación en pantalla. WhatsApp se abre para envío manual, nunca se registra como enviado por abrirlo.

## Acceso deliberadamente simplificado
Por decisión expresa del propietario, las clientas consultan y modifican las citas asociadas a un teléfono sin verificarlo. No es autenticación ni prueba de identidad: otra persona que conozca el teléfono puede consultar, cancelar, reprogramar y reseñar sus citas. La interfaz recuerda el número opcionalmente en el navegador. No se presentan observaciones internas, datos de otras personas ni detalles administrativos de pagos en esa consulta. Los endpoints están limitados por frecuencia; eso no convierte el número en una credencial privada.

La anfitriona entra con un PIN secreto de mínimo 8 dígitos, scrypt con sal, comparación constante, límite de intentos y sesión opaca HttpOnly/SameSite. Puede cambiarlo y revocar sesiones. No se requiere correo. Recuperación: procedimiento manual por el responsable del sistema.

## Arquitectura
Next.js App Router + TypeScript + Tailwind, componentes React, endpoints Node. Motor de disponibilidad en servidor. Supabase PostgreSQL: transacciones y exclusión GiST contra solapamientos. Cada operación de reserva/bloqueo se serializa por profesional, además de comprobar las restricciones. RLS habilitada y sin políticas públicas sobre información privada. Los clientes no acceden directamente a las tablas; la clave de servicio se usa únicamente en el servidor. Storage para imágenes. Netlify sirve la app mediante OpenNext.

Para una demostración local real sin credenciales se utiliza PostgreSQL embebido PGlite, persistido en disco. Ejecuta las mismas migraciones y funciones que Supabase. La demo está identificada y no puede activarse en Netlify. Producción requiere credenciales del propietario; no se crean cuentas ni se publica sin infraestructura configurada.

## Mapa de navegación y pantallas
- `/`: inicio, servicios destacados, trabajos, opiniones, ubicación.
- `/servicios`: catálogo, filtros, precios y duraciones.
- `/reservar`: servicio → día/hora → datos → revisión → confirmación.
- `/mis-citas`: teléfono → próximas/historial → cancelar/reprogramar/reseñar.
- `/portafolio`: galería por categoría, acceso a reservar.
- `/admin`: PIN → agenda diaria/semanal/mensual, citas y pagos, clientas, servicios/categorías, galería/reseñas, horarios/bloqueos y configuración.
- `/privacidad`: información de tratamiento de datos; responsable y plazo por validar antes de lanzar.

## Modelo de datos

Desde 004, ServiceBooking agrupa de 1 a 12 citas numeradas y conserva subtotal, descuento, total, cantidad, intervalo, plazo y políticas acordadas. Las reservas anteriores no se reconstruyen ni cambian: mantienen su pago individual. Las nuevas reservas generan un solo Payment ligado a la primera cita del grupo, que se consulta desde cualquiera de las sesiones; la agregación administrativa deduplica por identificador de pago. Coupon y CouponService definen descuentos y servicios permitidos; ServiceBooking conserva la aplicación y el código original. SessionCharge y SessionChargeHistory registran cargos y sus cambios de pago independientemente del paquete. Las tablas nuevas tienen RLS sin acceso público; las operaciones se realizan en el servidor. La creación del grupo, todas sus citas y el uso del cupón es transaccional y se serializa por profesional. La clave de solicitud evita duplicar una confirmación reintentada.
Salon 1—N Staff, ServiceCategory, Service, Customer, PortfolioImage. Staff 1—N BusinessHours, ScheduleBlock, Appointment. Customer 1—N Appointment. Appointment conserva precio, nombre y duración del servicio y referencia a Staff/Customer/Service; 1—N AppointmentStatusHistory y Payment; 1—0..1 SurveyResponse. SalonSettings 1—1 Salon. AdminUser y AdminSession separados de los datos públicos. RateLimit compartido entre instancias. Índices por teléfono, profesional/fecha, estados y pagos. Restricciones de rango horario, estrellas 1–5, importes positivos y cita única por reseña. Desactivar servicios conserva citas anteriores.

## Estructura
`src/app`: pantallas y API; `src/components`: interfaz; `src/lib`: dominio, validación, repositorio y seguridad; `supabase/migrations`: esquema y funciones; `supabase/seed.sql`: catálogo público; `tests`: reglas y concurrencia; `docs`: instalación y evidencia.

## Etapas
1. Base técnica, esquema y catálogo real verificado.
2. Disponibilidad, reserva, historial por teléfono, cancelación/reprogramación.
3. Panel, pagos, edición del catálogo y horarios, galería y reseñas.
4. Pruebas de reglas/concurrencia y revisión móvil.
5. Configurar Supabase/Storage/Netlify reales, validar imágenes y privacidad, y desplegar.

## Fuente
https://yabeautystudio.setmore.com/ consultada el 20-11-2026. Datos observados: nombre, profesional, 12 servicios con precios y duraciones, horarios, dirección, teléfono, Instagram y descripción. Categorías son una organización propuesta. BB Lips aparece en descripción pero no en catálogo: no se inventa precio ni duración. Política de Setmore sustituida por el límite acordado. Imágenes públicas sirven de referencia; confirmar autorización de reutilización antes de publicar. La disponibilidad privada y las citas existentes no se importan.
