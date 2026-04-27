# Safe Manual Sync

Safe Manual Sync es un plugin de Obsidian Desktop para sincronización manual y conservadora en Windows entre un vault local y una copia en iCloud Drive usando `robocopy`.

Está diseñado para este flujo:

1. Inicializar baseline solo cuando local e iCloud estén exactamente iguales.
2. Antes de trabajar en Windows: bajar desde iCloud.
3. Trabajar solo en el vault local que hayas seleccionado en la configuración.
4. Al terminar: subir a iCloud.
5. En iOS: usar el vault de iCloud normalmente.

El plugin existe porque trabajar directamente dentro de iCloud Drive en Windows puede producir conflictos, archivos duplicados y comportamiento inestable del sistema de archivos. Safe Manual Sync mantiene el trabajo de Windows en una carpeta local y solo replica carpetas mediante comandos explícitos.

## Seguridad Primero

`robocopy /MIR` puede borrar archivos en el destino. Este plugin nunca lo ejecuta directamente desde la UI. Cada sincronización pasa por validación de rutas, escaneo de snapshots, diff contra el último baseline seguro, decisión del planner, confirmación fuerte opcional, backup opcional y solo entonces `robocopy`.

Las reglas conservadoras son:

- Sin baseline no hay sincronización normal.
- La subida se bloquea si iCloud cambió desde el baseline.
- La bajada se bloquea si local cambió desde el baseline.
- Si ambos lados cambiaron, la sincronización se bloquea aunque sean archivos distintos.
- Los borrados en el origen son destructivos y requieren escribir `SUBIR` o `BAJAR`.
- Un código de salida de `robocopy` `>= 8` o `null` es un error.
- El baseline solo se actualiza después de un `robocopy` exitoso y un reescaneo correcto.
- Las plataformas que no sean Windows no pueden sincronizar.

Antes de empezar a usar el plugin con tu vault real, haz un backup manual completo de la bóveda y prueba el flujo con carpetas temporales. Para inicializar baseline, ambas carpetas deben estar exactamente iguales.

## Rutas

El plugin no trae rutas precargadas. Debes seleccionar manualmente:

- Vault local.
- Vault iCloud.
- Ruta de backups, si quieres mantener activado el backup antes de operaciones destructivas.

Cuando el plugin se ejecuta dentro de un vault de Obsidian Desktop, la ruta local se rellena por defecto con la ruta de ese vault abierto. La ruta de iCloud siempre debe seleccionarse manualmente.

Si intentas analizar, inicializar baseline o sincronizar sin seleccionar el vault local y el vault iCloud, el plugin bloqueará la operación y mostrará un aviso.

## Instalación En Desarrollo

```bash
npm install
npm run build
```

Copia o enlaza esta carpeta en:

```text
<vault>\.obsidian\plugins\safe-manual-sync
```

Los archivos mínimos que debe contener esa carpeta del plugin después de compilar son:

- `manifest.json`
- `main.js`
- `styles.css`

Después activa el plugin desde los ajustes de Obsidian. Prueba primero con carpetas temporales, no con tu vault real.

## Comandos

- `Safe Sync: Bajar desde iCloud`
- `Safe Sync: Subir a iCloud`
- `Safe Sync: Analizar estado`
- `Safe Sync: Inicializar baseline`
- `Safe Sync: Mostrar logs`

## Baseline Inicial

El baseline representa el último estado seguro conocido en el que local e iCloud son equivalentes. Usa `Safe Sync: Inicializar baseline` solo después de que ambas carpetas ya sean equivalentes. Si difieren, el plugin bloquea la inicialización y registra un resumen en los logs. Esta primera versión no fuerza un lado como fuente de verdad.

## Bloqueos Y Conflictos

Un bloqueo significa que el planner no puede demostrar que reemplazar el destino sea seguro. Si ambos lados cambiaron, inspecciona manualmente ambas carpetas y decide qué copia es correcta. No evites el bloqueo borrando el estado del plugin salvo que tengas un backup verificado y entiendas las consecuencias.

## Backups

La opción `Backup antes de operaciones destructivas` solo actúa cuando el planner permite una sincronización que incluye borrados en el origen. Como la copia final usa `robocopy /MIR`, esos borrados se propagarían al destino; por eso el plugin crea antes un backup del destino si la opción está activada.

El backup no copia el vault completo. Guarda una copia de los archivos del destino que van a desaparecer por esos borrados. Esto reduce mucho el uso de espacio en vaults con adjuntos grandes. Si justo los archivos que se van a borrar son grandes, el backup seguirá necesitando espacio suficiente para esos archivos concretos. Si el backup falla, la sincronización se bloquea.

## Exclusiones

Las exclusiones se aplican tanto al análisis como a `robocopy`. Los archivos excluidos se pasan a `robocopy` como `/XF` y las carpetas excluidas como `/XD`.

Por defecto se excluye toda la carpeta `.obsidian`, porque Obsidian modifica archivos como `types.json`, `workspace.json` y datos de plugins al abrir el vault. Safe Manual Sync sincroniza por defecto notas y adjuntos, no la configuración interna de Obsidian. Si quieres sincronizar configuración, puedes quitar `.obsidian` de carpetas excluidas, pero es más probable que aparezcan bloqueos por cambios automáticos.

## Logs

Los logs visibles desde `Safe Sync: Mostrar logs` son logs de la sesión actual del plugin. No se guardan como archivo permanente. La modal incluye un botón para copiarlos al portapapeles.

## Aviso Al Cerrar

La opción `Avisar al cerrar si hay cambios sin sincronizar` está activada por defecto. Cuando Obsidian va a cerrarse, el plugin hace una comparación rápida y síncrona de local e iCloud contra el baseline. Si detecta cambios, cancela el cierre y muestra una modal de Obsidian para volver a la app o cerrar sin sincronizar.

Este aviso no sincroniza automáticamente, no usa watchers y no sustituye al planner. Es solo un recordatorio conservador antes de salir.

## Aviso Al Abrir

Al abrir Obsidian, si ya existe baseline y el plugin detecta cambios en iCloud, muestra un aviso persistente con una `x` para cerrarlo. El aviso no se cierra solo y recuerda bajar los cambios antes de empezar a trabajar. Si también hay cambios locales, el aviso recomienda revisar Safe Sync antes de continuar.

Los avisos de apertura y cierre ignoran cambios dentro de `.obsidian`, por el mismo motivo.

## Limitaciones

Este plugin no implementa sincronización automática, watchers, merge de Markdown, resolución de conflictos, APIs de iCloud, soporte móvil, soporte macOS ni soporte Linux.
