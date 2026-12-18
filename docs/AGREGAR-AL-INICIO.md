# Tener la microapp en la pantalla de inicio

La app ya incluye un manifiesto con `display: standalone`, Inicio como URL de arranque, iconos de 192 y 512 px y el icono de Apple. Puede guardarse como un acceso en el teléfono y abrirse con apariencia de aplicación cuando el navegador lo admite.

**Un enlace compartido no añade la app automáticamente al teléfono de otra persona.** Quien recibe el enlace debe abrirlo y confirmar la acción en su propio dispositivo. Esta versión no intenta instalarla, conceder permisos ni mostrar solicitudes de instalación automáticamente.

## Flujo en la app

1. La clienta toca **Añadir a inicio** o **Más → Añadir y compartir**.
2. Se abre una ventana compacta con el título **Añadir a inicio**, tres pasos con iconos y una fila secundaria **Comparte la app** con Enviar (si existe menú nativo), WhatsApp y Copiar.
3. La guía sugiere Android o iPhone según el dispositivo y permite cambiar libremente la selección. En un equipo no reconocido se muestra Android inicialmente; no se bloquea ninguna opción.
4. La invitación de WhatsApp y el texto para compartir incluyen indicaciones breves para ambos sistemas, porque el teléfono de la persona receptora puede ser diferente al de quien comparte.

La ayuda **¿No ves la opción?** se despliega cuando se necesita. Copiar enlace copia exclusivamente la dirección pública de Inicio. Si falla, aparece un campo seleccionable para copiarlo manualmente. Los nombres de los controles pueden variar según la versión y el idioma del navegador.

## Guía de Android

Abrir el enlace en Chrome y buscar en el menú de tres puntos la opción para instalar o crear un acceso directo. Confirmar en el navegador. Algunas versiones muestran Agregar a pantalla de inicio; otras agrupan estas acciones en Instalar y crear acceso directo.

## Guía de iPhone

Abrir el enlace en Safari. En Compartir, disponible directamente o dentro del menú de página, buscar la acción para añadirlo al inicio. Si aparece Abrir como app web, activarlo y confirmar. El icono se crea en ese dispositivo.

Si la opción no aparece dentro de WhatsApp u otra vista previa, abrir el enlace en Chrome o Safari fuera de esa vista. No se requieren cuentas nuevas para agregar el icono ni se solicita permiso de notificaciones.

## Publicación

Extraer el ZIP, cargar la carpeta completa con **Drop new files** en el mismo proyecto de Netlify y publicar la nueva versión tras revisar la vista previa. No requiere SQL adicional ni variables nuevas. Conserva los arreglos de agenda y la optimización de fotos con calidad alta.

No se instaló ninguna app en el teléfono del usuario durante el desarrollo. Las guías se contrastaron con las fuentes oficiales; su comprobación final en un dispositivo real se realiza siguiendo los controles de ese navegador.

Fuentes oficiales consultadas:

- [Aplicaciones web en Chrome para Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=es).
- [Convertir un sitio en una app con Safari en iPhone](https://support.apple.com/es-mx/guide/iphone/iphea86e5236/ios).
