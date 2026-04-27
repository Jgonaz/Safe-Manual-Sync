# Pruebas Manuales

Usa primero carpetas desechables.

- Inicializar baseline cuando las carpetas sean idénticas.
- Intentar inicializar baseline cuando las carpetas difieran; debe bloquearse.
- Cambiar solo local y luego subir; debería permitirlo.
- Cambiar solo iCloud y luego bajar; debería permitirlo.
- Cambiar ambos lados; subida y bajada deben bloquearse.
- Borrar un archivo en el origen; la dirección permitida debe exigir confirmación fuerte.
- Cancelar o escribir mal la confirmación fuerte; `robocopy` no debe ejecutarse.
- Desactivar o romper una ruta de destino; la validación de rutas debe bloquear.
- Simular un fallo de `robocopy`; el baseline no debe actualizarse.
- Crear un archivo de lock; la sincronización debe bloquearse.
- Activar backup antes de sincronización destructiva y verificar que se crea el backup.
- Abrir logs y verificar que se ven la decisión del planner, el comando mostrado, el código de salida y la actualización de baseline.
- Copiar logs desde la modal y verificar que se copian al portapapeles.
- Abrir la configuración en un vault local nuevo; la ruta local debe rellenarse con el vault abierto.
- Modificar solo `.obsidian/workspace.json`; no debe contarse como cambio sincronizable por defecto.
- Con baseline inicializado y cambios pendientes, cerrar Obsidian con la `X`; debe aparecer el diálogo para cancelar o cerrar sin sincronizar.
- Desactivar `Avisar al cerrar si hay cambios sin sincronizar`; cerrar Obsidian con cambios pendientes no debe mostrar ese aviso del plugin.
- Con baseline inicializado, cambiar solo iCloud, abrir Obsidian; debe aparecer un aviso persistente indicando que conviene bajar cambios.
- Cerrar el aviso de inicio con la `x`; el aviso debe desaparecer sin ejecutar sincronización.
- Cambiar solo archivos dentro de `.obsidian` y abrir/cerrar Obsidian; los avisos de apertura/cierre no deben aparecer por esos cambios.
- Ejecutar en no-Windows; los comandos de sync deben mostrar el mensaje de solo Windows.
- Abrir la paleta de comandos con `Ctrl+P`, escribir `Safe Sync` y verificar que aparecen los comandos con nombres normales. Obsidian puede priorizar comandos recientes, así que el orden visual no siempre es alfabético puro.
- Pulsar el icono del ribbon sin baseline; debe intentar inicializar baseline.
- Pulsar el icono del ribbon con baseline ya inicializado y sin cambios; debe mostrar un aviso de que no hay cambios que sincronizar.
- Pulsar el icono del ribbon cuando solo cambió local; debe detectar subida y abrir directamente el plan de subida.
- Pulsar el icono del ribbon cuando solo cambió iCloud; debe detectar bajada y abrir directamente el plan de bajada.
- Pulsar el icono del ribbon cuando cambiaron ambos lados; debe bloquear y pedir revisar logs.
- Cambiar el idioma de Obsidian entre español e inglés y verificar que ajustes, comandos y modales cambian de idioma.
