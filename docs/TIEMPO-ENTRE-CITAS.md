# Actualización: preparación o descanso por servicio

Esta versión agrega un tiempo adicional después de cada servicio. Por ejemplo:

- Cita a las 18:00, servicio de 60 minutos y preparación de 15 minutos.
- La atención termina a las 19:00.
- La siguiente clienta puede empezar a las 19:15, respetando los horarios de inicio configurados.

## Actualizar la app que ya está en producción

1. Abre el proyecto de Supabase que utiliza la app.
2. Entra a **SQL Editor** y crea una consulta nueva (**New query**).
3. Abre el archivo `supabase/migrations/003_service_buffer.sql` incluido en este ZIP, copia todo su contenido, pégalo en esa consulta y pulsa **Run**. Espera a que termine correctamente.
4. Extrae el ZIP actualizado de la app. En el mismo proyecto de Netlify entra a **Versions → Drop new files** y carga la carpeta completa que contiene `package.json` y `netlify.toml`.
5. Conserva las variables del proyecto actual. Espera a que termine la compilación y abre la nueva vista previa en una pestaña aparte. Publica esa versión con **Publish** cuando la hayas comprobado.
6. Entra al panel de la anfitriona → **Servicios y categorías → Editar**. Configura **Preparación o descanso después del servicio (minutos)** y guarda.

Ejecuta primero el SQL y después actualiza el código. El SQL es compatible con la app anterior, por lo que puedes mantenerla publicada durante la actualización. No necesitas crear otro proyecto de Netlify ni otra base de datos.

**No vuelvas a ejecutar `001_schema.sql` ni `seed.sql` sobre tu base actual.** El archivo 003 agrega los campos y actualiza las reglas conservando citas, clientas, pagos y PIN. No modifica precios ni duraciones existentes. Puedes repetir el archivo 003 si fuera necesario: no reinicia los datos ni borra la configuración.

## Comportamiento

- El tiempo se configura individualmente en cada servicio, entre 0 y 720 minutos. Usa 0 para mantener citas consecutivas sin descanso.
- La duración pública sigue siendo el tiempo de atención de la clienta. La preparación posterior ocupa la agenda de la anfitriona.
- Atención y preparación deben caber dentro de la jornada y no pueden invadir otras citas ni bloqueos.
- La cuadrícula de inicios sigue siendo la configurada: con inicios cada 15 minutos y 20 minutos de preparación, el próximo inicio puede quedar 10 minutos después de terminar la preparación.
- Las citas existentes comienzan con 0 minutos adicionales. Las nuevas guardan el valor vigente al reservar; modificar un servicio no amplía retroactivamente las citas ya confirmadas.
- Reprogramar conserva el precio, duración y preparación originales, valida el nuevo intervalo y libera el anterior. Un intento fallido conserva la cita original.
- Cancelar o marcar una ausencia libera el intervalo. Completar una cita con preparación conserva su espacio hasta su final previsto, incluido el descanso.
- El panel muestra el tiempo adicional en el catálogo y la agenda; el detalle de cada cita indica su fin previsto.

## Verificación

Las pruebas automatizadas incluyen horarios consecutivos, preparación distinta de la cuadrícula, conflictos antes y después de otra cita, cierre, bloqueos, cambios de horario, cancelaciones, finalización, reprogramaciones, reservas simultáneas, inserciones SQL directas y migración de registros de la versión anterior.
