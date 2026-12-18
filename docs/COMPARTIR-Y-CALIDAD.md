# Compartir estudio y fotografías con mayor nitidez

## Compartir

- Inicio, Servicios y Portafolio incluyen una píldora flotante **Añadir a inicio**, con un área táctil de 46 px de alto. Se ancla dentro del marco de la app, 14 px por encima de la navegación inferior y respetando el área segura del teléfono.
- Tanto el flotante como **Más → Añadir y compartir** abren una ventana compacta de hasta 370 px, con margen exterior y esquinas redondeadas. **Añadir a inicio** es la acción principal: tres pasos con iconos de navegador, menú/compartir y añadir. La ayuda adicional queda plegada. En una fila inferior, **Comparte la app** ofrece Enviar, WhatsApp y Copiar.
- **Enviar** abre el menú nativo únicamente tras una segunda acción expresa. Si el navegador no lo admite o deniega su uso, se mantienen las otras opciones. El mensaje de invitación contiene instrucciones para Android y iPhone; copiar enlace conserva su significado y copia solo la URL.
- Copiar muestra **Enlace copiado** solo cuando el navegador confirma la escritura en el portapapeles. Si se bloquea, se deja un campo seleccionable con el enlace y una indicación para copiarlo manualmente.
- Se comparte solo la URL pública de Inicio en el dominio desde el que está abierta la app. No se incluyen rutas de citas, teléfonos, identificadores, consultas ni fragmentos. En una vista previa de Netlify se compartirá su dirección de prueba; las clientas deben utilizar la dirección publicada del salón.
- No se agregan pestañas a la navegación. El flotante no aparece en Reservar, Mis citas ni el panel de la anfitriona. Las hojas de detalles existentes conservan su prioridad y bloquean la interacción con lo que hay debajo.
- Compartir no instala la app en otro dispositivo. Las instrucciones, con selección Android/iPhone, explican cómo confirmarlo manualmente en Chrome o Safari. Ver `AGREGAR-AL-INICIO.md`.
- El envío es iniciado y completado por la clienta en la aplicación elegida. No se registra como mensaje enviado ni se envía información a contactos automáticamente. Cancelar el menú nativo no provoca una copia o un envío.

## Fotos

La salida WebP utiliza calidad alta (92), hasta 2000 píxeles en su lado mayor, sin recortes ni ampliación. Se retiró el objetivo de 512 KB y los intentos que bajaban sucesivamente la resolución/calidad. El peso depende del detalle de la imagen; el techo de seguridad de 4 MiB evita resultados desproporcionados, no es un tamaño objetivo.

La mayoría de las fotos se envía intacta al servidor para realizar una sola conversión. Los originales de entre 4 y 8 MiB se preparan en el navegador con calidad alta para no exceder el transporte de la función. Se mantienen transparencia y orientación; la compresión sigue siendo con pérdida, no una copia píxel a píxel.

Prueba local con la copia de la portada: PNG de 2.816.795 bytes → WebP de 209.348 bytes, calidad 92 y dimensiones 1200 × 1600. Las fotografías previamente guardadas no se reemplazan: para aplicar la nueva configuración, volver a subirlas mediante el panel.

## Publicar esta actualización

1. Extraer el ZIP completo.
2. En el mismo proyecto de Netlify, usar **Drop new files** y cargar la carpeta que contiene `package.json` y `netlify.toml`.
3. Abrir la vista previa en una pestaña independiente, revisar Compartir y Más, y pulsar **Publish** cuando esté comprobada.

No se requieren SQL adicional ni nuevas variables. El ZIP conserva los arreglos de bloqueos, tiempo entre citas, pagos y acceso administrativo. Se conservan las variables y la base de datos del proyecto actual.

Referencias: [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), [Clipboard](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText) y [WebP en sharp](https://sharp.pixelplumbing.com/api-output/#webp).
