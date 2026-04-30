# Arquitectura

Safe Manual Sync separa las decisiones de seguridad de la UI y de la copia final.

- `SnapshotService` escanea carpetas y genera snapshots normalizados de archivos.
- `DiffEngine` compara snapshots actuales contra el baseline.
- `SyncPlanner` decide `allowed`, `blocked` o `noop`.
- `ReconcilePlanner` decide si es seguro copiar archivos individuales en ambos sentidos cuando local e iCloud cambiaron archivos distintos.
- `RobocopyExecutor` ejecuta la copia final solo después de que el planner la permita.
- `ReconcileExecutor` ejecuta copias puntuales por archivo sin usar `robocopy /MIR`.
- `StateStore` persiste ajustes y baseline mediante `loadData` / `saveData` de Obsidian.
- `LockService` bloquea intentos de sincronización concurrentes.
- `BackupService` crea backups del destino antes de operaciones destructivas cuando está activado.
- `Logger` registra análisis, decisiones del planner, backup, salida de robocopy y errores.
- Los módulos de UI muestran ajustes, resúmenes de plan, confirmación fuerte y logs.

El límite importante es que el planner va antes que el executor. La UI nunca llama a `robocopy` directamente ni copia archivos sin un plan previo.
