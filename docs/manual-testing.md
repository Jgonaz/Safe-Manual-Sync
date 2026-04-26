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
- Ejecutar en no-Windows; los comandos de sync deben mostrar el mensaje de solo Windows.
