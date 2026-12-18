# Cupones después de reservar

Actualización del 4 de diciembre de 2026.

## Clienta

1. Abre Mis citas y busca con el teléfono que usó al reservar, o entra con el teléfono que recuerda el dispositivo.
2. En una cita elegible, pulsa Aplicar cupón.
3. Abre ¿Tienes un cupón?, introduce el código y pulsa Revisar cupón.
4. Revisa el precio acordado, el descuento y el nuevo total.
5. Pulsa Confirmar descuento. Mis citas y el pago pendiente de la anfitriona se actualizan.

El cupón también puede seguir utilizándose durante la reserva inicial.

## Anfitriona

Al registrar una cita desde Nueva cita, selecciona servicio y horario e introduce los datos de la clienta. En ¿Tienes un cupón? introduce el código y pulsa Aplicar cupón. El total a pagar muestra el descuento antes de Registrar cita. También funciona al registrar paquetes de varias sesiones.

En una cita existente y elegible, abre su detalle → Aplicar cupón a esta cita. Revisa y confirma el descuento. El historial registra quién aplicó el cupón y el total anterior/nuevo.

## Reglas

- Se puede añadir un cupón mientras la cita esté confirmada, no haya comenzado y el pago siga pendiente. En paquetes, ninguna sesión activa puede haber comenzado, completado o quedado ausente.
- Un cupón por reserva. No se reemplaza ni se acumula con otro; repetir una confirmación exitosa no vuelve a consumir un uso.
- El cupón debe estar vigente, activo, tener usos disponibles y aplicar al servicio reservado. No hay límite por teléfono.
- El descuento posterior usa el precio guardado al reservar. Cambiar después el precio del catálogo o desactivar el servicio no cambia ese importe.
- En paquetes, se descuenta una vez sobre el total y se actualiza el único pago compartido. No se cobra sesión por sesión. Los cargos de reprogramación se conservan separados.
- Un descuento fijo nunca produce un total negativo. Si queda en cero, se conserva el estado pendiente hasta que la anfitriona lo registre según su gestión habitual.
- No modifica fechas, duración, preparación ni políticas. No realiza cobros en línea ni reembolsos.
- Una reserva cancelada sigue consumiendo el uso ya registrado del cupón, igual que antes de esta actualización.

## Actualizar la app existente

Esta guía supone que ya está instalada la versión de paquetes y cupones (migración 004).

1. En el SQL Editor del proyecto Supabase de la app, abre una consulta nueva.
2. Copia y ejecuta todo `supabase/migrations/006_late_coupons.sql` (también entregado como `006_late_coupons.sql`). Puede ejecutarse de nuevo; no carga ni borra datos del negocio.
3. Publica el ZIP completo actualizado mediante el mismo flujo de carga de archivos con compilación del proyecto de Netlify que ya funciona. Conserva las variables actuales.
4. Comprueba Mis citas y Nueva cita en la versión nueva. Los botones de aplicar después aparecen solo cuando la cita cumple las reglas.

No volver a ejecutar `001_schema.sql`, `seed.sql`, ni migraciones anteriores para esta actualización. No crear un proyecto nuevo de Netlify o Supabase. No agregar variables ni instalar dependencias adicionales.

El SQL se instala antes de publicar la interfaz nueva. Conserva compatibilidad con los comandos anteriores. Revertir la interfaz no requiere deshacer la migración; no eliminar funciones ni historial para volver al ZIP anterior.

## Implementación y validación

El servidor comprueba el teléfono o la sesión administrativa y valida los importes. PostgreSQL vuelve a revisar el cupón dentro de la transacción que cambia el total, el pago pendiente y el historial. La cotización no consume usos. El mismo bloqueo de comandos protege el último uso entre reservas nuevas y descuentos posteriores. Se conservan RLS y los permisos de ejecución exclusivos del servidor.

Las nueve pruebas SQL nuevas cubren precio original, identidad, importe revisado, servicios permitidos, vigencia, cambios del cupón, doble envío, último uso compartido, pagos pagados, estados/fechas de cita, paquetes, descuentos fijos, migración repetible y citas anteriores sin agrupación. La prueba de API adicional recorre clienta y anfitriona, con intentos sin teléfono, teléfono incorrecto y total manipulado. La suite completa aprueba 99 pruebas.

Las pruebas usan datos ficticios locales. No requieren visitas ni despliegues en Netlify ni datos de Supabase real. El registro completo de comprobación visual está en `VERIFICACION.md`.
