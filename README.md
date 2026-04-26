# Safe Manual Sync

Safe Manual Sync es un plugin de Obsidian Desktop para sincronización manual y conservadora en Windows entre un vault local y una copia en iCloud Drive usando `robocopy`.

Está diseñado para este flujo:

1. Antes de trabajar en Windows: bajar desde iCloud.
2. Trabajar solo en `C:\Obsidian\Vault`.
3. Al terminar: subir a iCloud.
4. En iOS: usar el vault de iCloud normalmente.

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

## Rutas Por Defecto

- Vault local: `C:\Obsidian\Vault`
- Vault iCloud: `C:\Users\jgona\iCloudDrive\Obsidian\Vault`
- Backups: `C:\Obsidian\.safe-sync-backups`

## Instalación En Desarrollo

```bash
npm install
npm run build
```

Copia o enlaza esta carpeta en:

```text
<vault>\.obsidian\plugins\safe-manual-sync
```

Después activa el plugin desde los ajustes de Obsidian. Prueba primero con carpetas temporales, no con tu vault real.

## Comandos

- `Safe Sync: Subir a iCloud`
- `Safe Sync: Bajar desde iCloud`
- `Safe Sync: Analizar estado`
- `Safe Sync: Inicializar baseline`
- `Safe Sync: Mostrar logs`

## Baseline Inicial

El baseline representa el último estado seguro conocido en el que local e iCloud son equivalentes. Usa `Safe Sync: Inicializar baseline` solo después de que ambas carpetas ya sean equivalentes. Si difieren, el plugin bloquea la inicialización y registra un resumen en los logs. Esta primera versión no fuerza un lado como fuente de verdad.

## Bloqueos Y Conflictos

Un bloqueo significa que el planner no puede demostrar que reemplazar el destino sea seguro. Si ambos lados cambiaron, inspecciona manualmente ambas carpetas y decide qué copia es correcta. No evites el bloqueo borrando el estado del plugin salvo que tengas un backup verificado y entiendas las consecuencias.

## Limitaciones

Este plugin no implementa sincronización automática, watchers, merge de Markdown, resolución de conflictos, APIs de iCloud, soporte móvil, soporte macOS ni soporte Linux.
