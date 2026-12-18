# Optimización automática de fotografías

## Uso

La anfitriona sigue usando **Subir fotografía** en el panel. Puede seleccionar JPG, PNG o WebP. El servidor verifica la imagen real, la convierte a WebP y guarda la copia optimizada. No debe convertirla manualmente ni elegir una calidad.

Esta mejora cubre las subidas del panel que usan el mismo botón: foto de Inicio, logo, servicios y portafolio. Un enlace de imagen pegado directamente no pasa por la subida y no se transforma.

## Actualizar la app

1. Extraer el ZIP completo de esta versión.
2. En el mismo proyecto de Netlify, usar **Drop new files** y cargar la carpeta que contiene `package.json` y `netlify.toml`.
3. Revisar la nueva vista previa y publicarla mediante **Publish**. Conservar las variables actuales.

No se requiere SQL adicional ni una cuenta de pago para el procesamiento: se usa la dependencia `sharp` en la función existente. El procesamiento consume los recursos y límites habituales del alojamiento.

Las fotografías ya publicadas no se reemplazan automáticamente. Para reducirlas, volver a seleccionar la foto original con **Subir fotografía** y guardar el servicio, trabajo o configuración correspondiente. Se genera una URL nueva, de modo que el navegador muestra la imagen actualizada. No se borran automáticamente los archivos anteriores de Storage.

## Reglas

- Entrada: JPG, PNG o WebP de hasta 8 MiB. La validación considera los bytes reales, además de decodificar la imagen; no confía en el nombre ni el MIME que envía el celular.
- Límite de resolución de entrada: 64 millones de píxeles. Se rechazan archivos vacíos, corruptos, formatos no admitidos y animaciones con un mensaje comprensible.
- Salida: WebP manteniendo proporción, con el lado mayor de hasta 2000 px. Nunca se amplía una foto pequeña ni se recorta.
- Calidad fija alta: 92, con submuestreo optimizado. Se eliminó el objetivo de 512 KiB y las reducciones sucesivas de calidad y dimensiones. El archivo puede pesar más cuando su detalle lo requiere. Existe únicamente un techo de seguridad de 4 MiB; si se supera, se solicita otra copia en lugar de degradar la foto automáticamente.
- Los originales de hasta 4 MiB se envían intactos al servidor para evitar doble compresión. Para originales entre 4 y 8 MiB, el navegador prepara una copia de hasta 2000 px con calidad 0,96. Si el navegador no puede prepararla o no cabe en 4 MiB, pide una copia menor para respetar el tamaño de transporte de la función.
- Se preserva la transparencia de PNG/logos. Se corrige la orientación EXIF y se retiran los metadatos originales.
- El servidor guarda solo el resultado `.webp` con MIME `image/webp`. Usa un UUID nuevo, sin sobrescribir, y un año de caché para esa URL única.
- Autenticación de la anfitriona, comprobación de origen y límite de subidas se conservan antes de procesar o guardar.
- Las dimensiones y calidad pueden adaptarse para reducir el peso. La conversión utiliza compresión con pérdida: no se promete identidad píxel a píxel con el original.

## Prueba con la portada actual

El 23 de noviembre de 2026 se descargó una copia de la portada pública y se convirtió localmente con el mismo código de la aplicación:

| Medida | Original | Resultado |
|---|---:|---:|
| Formato | PNG | WebP |
| Peso | 2.816.795 bytes | 209.348 bytes |
| Dimensiones | 1200 × 1600 | 1200 × 1600 |

Reducción con la configuración de calidad alta: **92,57 %**. Tiempo de procesamiento en la prueba local: aproximadamente 0,43 segundos. Se inspeccionaron visualmente las copias. La imagen publicada no se modificó ni se subió el resultado de la prueba a Supabase. El porcentaje y el tiempo varían según cada foto y el servidor. La configuración anterior producía 93.388 bytes; se prefirió conservar más detalle con la nueva salida de 209.348 bytes.

La suite incluye pruebas que comprueban que una foto con mucho detalle conserva su resolución y puede superar los 512 KiB, además de proporción, transparencia, orientación, preparación de subida y controles de acceso. El test de Storage usa una implementación simulada sin conexiones ni credenciales reales; comprueba extensión, bytes, MIME y caché de la ruta real.

Referencias técnicas: [salida WebP de sharp](https://sharp.pixelplumbing.com/api-output/#webp) y [opciones de entrada](https://sharp.pixelplumbing.com/api-constructor/).
