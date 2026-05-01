# Modelo De Seguridad

El baseline es el último estado conocido como seguro: local e iCloud eran equivalentes después de una inicialización o una sincronización correcta.

Cada sincronización compara tres estados:

1. Baseline.
2. Snapshot local actual.
3. Snapshot iCloud actual.

La subida solo es segura cuando local cambió e iCloud no. La bajada solo es segura cuando iCloud cambió y local no. Si ambos lados cambiaron, la subida y la bajada bloquean porque una dirección completa con `/MIR` podría sobrescribir trabajo válido.

La fusión de cambios no conflictivos solo permite el caso limitado de archivos distintos cambiados en cada lado. Está activada por defecto, no hace merge automático de Markdown y puede desactivarse desde ajustes. Si el mismo archivo cambió en local e iCloud, o si hay borrados, bloquea.

Excepción: si el mismo archivo cambiado en ambos lados está dentro de `.obsidian`, se trata como configuración de Obsidian y se da prioridad a la copia local de Windows. En ese caso se copia local → iCloud y no se hace merge de contenido.

Los `Archivos laxos con mtime` reducen falsos positivos de archivos que Obsidian toca al abrir o cerrar. Esta laxitud solo ignora diferencias de fecha; no oculta altas, borrados, cambios de tamaño ni diferencias de hash cuando el hash estricto está activo. Tampoco excluye esos archivos de `robocopy`.

Además, la planificación de sincronización ignora los cambios dentro de `.obsidian` para que la configuración interna de Obsidian no dispare avisos ni bloqueos. Esta regla solo afecta a la decisión previa: si una sincronización se ejecuta por cambios fuera de `.obsidian`, `robocopy` seguirá copiando también `.obsidian` salvo que el usuario la haya excluido explícitamente.

Los borrados en el origen son destructivos porque `/MIR` borrará los archivos correspondientes en el destino. La sincronización destructiva exige aceptar un aviso adicional antes de continuar. Si el backup antes de sincronización destructiva está activado, un fallo de backup bloquea la sincronización.

## Backups

El backup se crea solo cuando el planner marca el plan como destructivo. En la práctica, esto ocurre cuando el origen tiene archivos eliminados respecto al baseline y la dirección elegida está permitida, porque `/MIR` borraría esos archivos en el destino.

La estrategia actual copia solo los archivos del destino que van a desaparecer por esos borrados. No copia todo el vault. Esto reduce el coste para vaults con vídeos, PDFs o adjuntos grandes. Aun así, si los archivos que se van a borrar son grandes, el backup necesitará espacio para esos archivos concretos. Si no hay espacio suficiente o la copia falla, la sincronización no continúa.

El baseline nunca se actualiza antes de `robocopy`, después de un `robocopy` fallido ni después de un reescaneo posterior sospechoso.

El comando `Safe Sync: Inicializar baseline` puede sobrescribir un baseline existente. No copia archivos. Solo guarda un nuevo baseline si local e iCloud tienen los mismos archivos y tamaños. Si `Hash estricto` está activado, también exige hashes iguales. La comparación de inicialización ignora diferencias de `mtime` cuando el hash estricto está desactivado, porque una copia reconstruida puede conservar contenido y tamaño aunque tenga timestamps nuevos.
