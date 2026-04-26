# AGENTS.md

## Proyecto

Este repositorio contiene un plugin de Obsidian Desktop para sincronización manual segura entre un vault local de Windows y una copia en iCloud Drive.

Nombre del plugin: Safe Manual Sync  
ID del plugin: safe-manual-sync  
Repositorio/directorio: Safe-Manual-Sync  
Plataforma objetivo: solo Windows  
Lenguaje principal: TypeScript  

## Idioma de documentación

Toda la documentación del proyecto debe estar siempre en castellano.

Esto incluye, como mínimo:

- `README.md`.
- `CHANGELOG.md`.
- Todos los archivos dentro de `docs/`.
- Cualquier otro archivo Markdown de documentación que se añada en el futuro.

Los identificadores técnicos, nombres de comandos, flags, rutas, APIs y fragmentos de código pueden permanecer en inglés cuando sea lo natural o necesario.

## Contexto

El usuario trabaja con Obsidian en Windows y en iOS.

En iOS usa iCloud Drive sin problema.  
En Windows no quiere trabajar directamente sobre iCloud Drive porque puede provocar conflictos, duplicados o errores.

El flujo deseado es:

1. Trabajar en un vault local de Windows.
2. Mantener una copia del vault en iCloud Drive.
3. Sincronizar manualmente entre ambas carpetas usando acciones explícitas.
4. Evitar pérdida de datos por encima de cualquier otra prioridad.

Rutas por defecto:

- Vault local: `C:\Obsidian\Vault`
- Vault iCloud: `C:\Users\jgona\iCloudDrive\Obsidian\Vault`

## Objetivo del plugin

Crear un plugin de Obsidian Desktop para Windows que permita sincronizar manualmente estas dos carpetas:

- Subir a iCloud: local → iCloud
- Bajar desde iCloud: iCloud → local

La copia final se hará con `robocopy`, pero `robocopy` nunca debe ejecutarse sin una fase previa de análisis, planificación y confirmación cuando corresponda.

## Principio principal de seguridad

Este plugin no debe preguntarse simplemente:

> ¿Cómo copio una carpeta sobre otra?

Debe preguntarse:

> ¿Es seguro hacer que esta carpeta reemplace a la otra ahora mismo?

Como `robocopy /MIR` puede borrar archivos del destino, todo el diseño debe ser conservador.

Ante la duda, bloquear.

## Reglas de seguridad obligatorias

- Nunca ejecutar `robocopy /MIR` sin análisis previo.
- Nunca actualizar el baseline si `robocopy` falla.
- Tratar códigos de salida de `robocopy >= 8` como error.
- Tratar `exitCode === null` como error.
- Bloquear la sincronización si local e iCloud han cambiado desde el último baseline correcto.
- Bloquear subida si iCloud ha cambiado desde el último baseline.
- Bloquear bajada si local ha cambiado desde el último baseline.
- Pedir confirmación fuerte antes de operaciones destructivas.
- Crear backup antes de operaciones destructivas cuando esa opción esté activada.
- No implementar sincronización automática.
- No implementar watchers.
- No implementar resolución automática de conflictos.
- No hacer merge automático de Markdown.
- No añadir soporte para macOS, Linux ni móvil.
- No ocultar errores importantes.
- No convertir errores críticos en avisos superficiales.
- No ejecutar acciones destructivas sin confirmación explícita.

## Plataforma

El plugin debe funcionar solo en Windows.

Si `process.platform !== "win32"`:

- No debe ejecutar `robocopy`.
- Debe mostrar un aviso claro.
- Puede permitir abrir ajustes o logs.
- No debe permitir sincronizar.

Mensaje recomendado:

> Safe Manual Sync solo está disponible en Windows porque depende de robocopy.

## Flujo funcional esperado

El plugin debe ofrecer dos acciones principales:

### Subir a iCloud

Dirección:

```text
C:\Obsidian\Vault → C:\Users\jgona\iCloudDrive\Obsidian\Vault
```

Flujo obligatorio:

1. Verificar que se está ejecutando en Windows.
2. Verificar rutas.
3. Verificar que no hay otra sincronización en curso.
4. Cargar estado persistente.
5. Escanear snapshot local.
6. Escanear snapshot iCloud.
7. Comparar ambos contra el baseline.
8. Generar plan de sincronización.
9. Bloquear si iCloud ha cambiado.
10. Bloquear si ambos lados han cambiado.
11. Pedir confirmación fuerte si hay deletes.
12. Crear backup si corresponde.
13. Ejecutar `robocopy`.
14. Interpretar código de salida.
15. Si `exitCode < 8`, reescanear y actualizar baseline.
16. Si `exitCode >= 8`, no actualizar baseline.
17. Guardar logs.
18. Liberar lock.

### Bajar desde iCloud

Dirección:

```text
C:\Users\jgona\iCloudDrive\Obsidian\Vault → C:\Obsidian\Vault
```

Flujo obligatorio:

1. Verificar que se está ejecutando en Windows.
2. Verificar rutas.
3. Verificar que no hay otra sincronización en curso.
4. Cargar estado persistente.
5. Escanear snapshot local.
6. Escanear snapshot iCloud.
7. Comparar ambos contra el baseline.
8. Generar plan de sincronización.
9. Bloquear si local ha cambiado.
10. Bloquear si ambos lados han cambiado.
11. Pedir confirmación fuerte si hay deletes.
12. Crear backup si corresponde.
13. Ejecutar `robocopy`.
14. Interpretar código de salida.
15. Si `exitCode < 8`, reescanear y actualizar baseline.
16. Si `exitCode >= 8`, no actualizar baseline.
17. Guardar logs.
18. Liberar lock.

## Baseline

El baseline representa el último estado conocido seguro en el que local e iCloud estaban sincronizados correctamente.

El baseline debe guardarse usando la API de Obsidian, preferiblemente con `loadData` / `saveData`.

Modelo conceptual:

```ts
interface SyncState {
  version: number;
  localPath: string;
  cloudPath: string;
  lastSuccessfulSyncAt?: string;
  lastDirection?: "upload" | "download" | "initial";
  baseline?: Snapshot;
  lastKnownRobocopyExitCode?: number;
  lastRunSummary?: string;
}

interface Snapshot {
  createdAt: string;
  rootPath: string;
  files: Record<string, FileSnapshot>;
}

interface FileSnapshot {
  relativePath: string;
  size: number;
  mtimeMs: number;
  hash?: string;
}
```

Reglas:

- No hay sincronización normal sin baseline.
- El baseline solo se inicializa si ambas carpetas son equivalentes.
- El baseline solo se actualiza tras una sincronización exitosa.
- El baseline no debe actualizarse si `robocopy` falla.
- Después de un `robocopy` exitoso, se debe reescanear antes de guardar el nuevo baseline.

## Detección de cambios

Se deben comparar tres estados:

1. Baseline.
2. Snapshot local actual.
3. Snapshot iCloud actual.

Para cada lado se debe calcular:

- Archivos añadidos.
- Archivos modificados.
- Archivos eliminados.
- Archivos sin cambios.

Un archivo está modificado si:

- Existe en baseline y existe ahora.
- Pero cambia el tamaño.
- O cambia el `mtimeMs` más allá de la tolerancia configurada.
- O cambia el hash si se está usando hash estricto.

Tolerancia recomendada:

```text
mtimeToleranceMs = 2000
```

El plugin debe normalizar rutas relativas usando `/`.

En Windows, las comparaciones de ruta deben ser case-insensitive.

## Hashes

No calcular hashes completos siempre por defecto.

Estrategia recomendada:

- Por defecto usar `relativePath + size + mtimeMs`.
- Usar hash si `strictHash` está activado.
- Opcionalmente calcular hash solo para confirmar cambios sospechosos.

El objetivo es equilibrar seguridad y rendimiento.

## Matriz de decisión del planner

El `SyncPlanner` debe decidir si una acción se permite, se bloquea o no hace nada.

| Estado detectado | Subir a iCloud | Bajar desde iCloud |
|---|---|---|
| Sin baseline | Bloquear | Bloquear |
| Nada cambió | No-op | No-op |
| Solo cambió local | Permitir | Bloquear |
| Solo cambió iCloud | Bloquear | Permitir |
| Cambiaron ambos | Bloquear | Bloquear |

Reglas adicionales:

- Si el destino ha cambiado desde baseline, bloquear.
- Si ambos lados han cambiado, bloquear.
- Si el mismo archivo ha cambiado en ambos lados, marcar conflicto fuerte.
- Si hay cambios en ambos lados aunque sean archivos diferentes, bloquear en la primera versión.
- Si hay archivos eliminados en el origen, marcar la acción como destructiva.
- Si la acción es destructiva, pedir confirmación fuerte.

## Confirmación fuerte

Si una acción puede borrar archivos en el destino por el uso de `/MIR`, no basta con pulsar aceptar.

Debe pedirse escribir una palabra concreta:

- Para subida: `SUBIR`
- Para bajada: `BAJAR`

Sin esa confirmación, no se ejecuta `robocopy`.

## Robocopy

Flags base recomendados:

```text
/MIR /FFT /R:1 /W:1 /XJ /NP /TEE
```

Significado:

- `/MIR`: replica origen en destino, incluyendo borrados.
- `/FFT`: tolerancia de timestamp compatible con sistemas de archivos con menor precisión.
- `/R:1`: un reintento.
- `/W:1`: espera de un segundo entre reintentos.
- `/XJ`: evita junctions.
- `/NP`: no muestra progreso porcentual.
- `/TEE`: muestra salida y permite log.

Reglas:

- Usar `spawn`, no `exec`, para evitar problemas con salidas grandes.
- Capturar `stdout` y `stderr`.
- Registrar el comando mostrado.
- No interpolar rutas de forma insegura.
- Tratar `exitCode < 8` como éxito.
- Tratar `exitCode >= 8` como error.
- Tratar `exitCode === null` como error.
- Guardar el código exacto en logs.

## Backups

Antes de una acción destructiva, si `backupBeforeDestructiveSync` está activo:

- Crear backup del destino o de los archivos afectados.
- Si falla el backup, bloquear la sincronización.
- Priorizar simplicidad y seguridad sobre eficiencia.

Ruta por defecto sugerida:

```text
C:\Obsidian\.safe-manual-sync-backups
```

Estructura sugerida:

```text
C:\Obsidian\.safe-manual-sync-backups\2026-04-26_18-30-00_upload\
```

## Lock

Debe existir un bloqueo para impedir sincronizaciones simultáneas.

Implementar:

- Lock en memoria.
- Lock persistente mediante archivo o estado local.

Modelo conceptual:

```ts
interface SyncLock {
  startedAt: string;
  direction: "upload" | "download";
  pid: number;
}
```

Reglas:

- Si hay lock activo, bloquear.
- Liberar lock en `finally`.
- Si hay lock antiguo, informar claramente.
- No liberar automáticamente un lock salvo que sea claramente seguro y esté documentado.

## Logs

Debe haber un `Logger` centralizado.

Registrar como mínimo:

- Inicio de análisis.
- Rutas usadas.
- Resultado del diff.
- Decisión del planner.
- Motivos de bloqueo.
- Si la acción es destructiva.
- Confirmación del usuario.
- Inicio de backup.
- Resultado del backup.
- Comando `robocopy` mostrado.
- Salida de `robocopy`.
- Código de salida de `robocopy`.
- Si se actualizó baseline.
- Errores.

Debe existir una forma sencilla de ver logs desde Obsidian.

## UI mínima

No hace falta una UI compleja.

Debe haber:

- Settings tab.
- Comandos de Obsidian.
- Notices para resultados breves.
- Modal de plan antes de ejecutar.
- Modal de confirmación fuerte si hay acción destructiva.
- Vista o modal de logs.

Comandos esperados:

- `Safe Sync: Subir a iCloud`
- `Safe Sync: Bajar desde iCloud`
- `Safe Sync: Analizar estado`
- `Safe Sync: Inicializar baseline`
- `Safe Sync: Mostrar logs`

## Ajustes esperados

Configurable desde Obsidian:

- Ruta local del vault.
- Ruta iCloud del vault.
- Ruta de backups.
- Flags adicionales de `robocopy`.
- Exclusiones de archivos.
- Exclusiones de carpetas.
- Activar/desactivar hash estricto.
- Tolerancia de `mtime`.
- Activar/desactivar backup antes de acciones destructivas.

Valores por defecto:

```ts
localPath = "C:\\Obsidian\\Vault";
cloudPath = "C:\\Users\\jgona\\iCloudDrive\\Obsidian\\Vault";
backupPath = "C:\\Obsidian\\.safe-manual-sync-backups";
robocopyFlags = ["/MIR", "/FFT", "/R:1", "/W:1", "/XJ", "/NP", "/TEE"];
mtimeToleranceMs = 2000;
strictHash = false;
backupBeforeDestructiveSync = true;
```

## Validación de rutas

Antes de sincronizar:

- Verificar que `localPath` existe.
- Verificar que `cloudPath` existe.
- Verificar que son carpetas.
- Verificar que no son iguales.
- Verificar que una ruta no está dentro de la otra.
- Verificar que ambas parecen vaults de Obsidian si es razonable.
- No crear automáticamente carpetas principales sin confirmación.

Caso peligroso que debe bloquearse:

```text
localPath = C:\Obsidian
cloudPath = C:\Obsidian\Vault
```

## Arquitectura esperada

Separar el proyecto en módulos parecidos a estos:

- `SnapshotService`: escanea carpetas y genera snapshots.
- `DiffEngine`: compara snapshots contra el baseline.
- `SyncPlanner`: decide si una sincronización es segura, destructiva o debe bloquearse.
- `RobocopyExecutor`: ejecuta `robocopy` y gestiona códigos de salida.
- `StateStore`: guarda y carga estado persistente.
- `LockService`: evita sincronizaciones simultáneas.
- `BackupService`: crea backups antes de operaciones destructivas.
- `Logger`: centraliza logs.
- UI mínima para ajustes, plan de sincronización, confirmaciones y logs.

Estructura sugerida:

```text
src/
  main.ts
  settings/
    settings.ts
    settings-tab.ts
  state/
    state-store.ts
    sync-state.ts
  snapshot/
    snapshot-service.ts
    snapshot-types.ts
    hash-service.ts
    ignore-rules.ts
  diff/
    diff-engine.ts
    diff-types.ts
  planner/
    sync-planner.ts
    sync-plan-types.ts
  backup/
    backup-service.ts
  robocopy/
    robocopy-executor.ts
    robocopy-types.ts
    robocopy-exit-codes.ts
  lock/
    lock-service.ts
  logging/
    logger.ts
    log-view.ts
  ui/
    confirm-modal.ts
    plan-modal.ts
    status-bar.ts
  utils/
    platform.ts
    paths.ts
    time.ts
    errors.ts
```

## Calidad de código

Preferir:

- TypeScript claro.
- Tipos explícitos.
- Servicios pequeños.
- Funciones puras para diff y planner cuando sea posible.
- Logs útiles.
- Errores claros.
- Separación entre planificación y ejecución.
- Separación entre lógica de seguridad y UI.

Evitar:

- Funciones gigantes.
- `catch` silenciosos.
- Strings mágicos repartidos.
- Lógica de seguridad dentro de componentes UI.
- Ejecutar `robocopy` directamente desde la UI.
- Actualizar estado desde varios sitios.
- Mezclar análisis, confirmación y ejecución en una sola función.

## Comandos de desarrollo

Cuando estén disponibles, usar:

```bash
npm install
npm run build
npm run test
```

## Tests recomendados

Si se configura entorno de tests, añadir tests para:

- `DiffEngine`
- `SyncPlanner`
- Interpretación de códigos de salida de `robocopy`
- Validación de rutas

Casos mínimos del planner:

1. Sin baseline:
   - upload bloqueado
   - download bloqueado

2. Nada cambió:
   - noop

3. Solo local cambió:
   - upload permitido
   - download bloqueado

4. Solo iCloud cambió:
   - upload bloqueado
   - download permitido

5. Ambos cambiaron:
   - upload bloqueado
   - download bloqueado

6. Delete en origen:
   - permitido si el destino no cambió
   - `destructive = true`
   - `requiresStrongConfirmation = true`

## Documentación esperada

Crear documentación clara en `/docs`.

Archivos recomendados:

```text
docs/
  architecture.md
  safety-model.md
  sync-flow.md
  robocopy.md
  conflict-detection.md
  development.md
  manual-testing.md
```

README.md debe explicar:

- Qué problema resuelve.
- Por qué no trabajar directamente sobre iCloud en Windows.
- Flujo recomendado.
- Advertencias sobre `/MIR`.
- Cómo instalar en modo desarrollo.
- Cómo configurar rutas.
- Cómo inicializar baseline.
- Qué significan los bloqueos.
- Qué hacer si hay conflicto.
- Limitaciones.

## Flujo recomendado de usuario

El flujo recomendado para usar el plugin es:

1. Antes de trabajar en Windows: bajar desde iCloud.
2. Trabajar solo en `C:\Obsidian\Vault`.
3. Al terminar en Windows: subir a iCloud.
4. En iOS: usar iCloud normalmente.

Regla mental:

> No editar en Windows local y en iOS entre medias sin sincronizar.

El plugin debe detectar y bloquear situaciones en las que esta regla se haya roto.

## No hacer

No implementar:

- Sincronización automática.
- Watchers.
- Merge automático.
- Resolución automática de conflictos.
- Integración específica con API de iCloud.
- Soporte móvil.
- Soporte macOS.
- Soporte Linux.
- Uso de `/MIR` sin preflight.
- Actualización de baseline si hay error.
- Borrado permanente sin backup cuando el backup esté activado.

## Checklist antes de considerar una tarea terminada

- El proyecto compila correctamente.
- El plugin carga en Obsidian Desktop.
- El plugin solo permite sincronizar en Windows.
- El planner bloquea sincronizaciones inseguras.
- El baseline solo se actualiza después de una sincronización exitosa.
- Los códigos de salida de `robocopy` se interpretan correctamente.
- Las operaciones destructivas requieren confirmación fuerte.
- Los logs explican por qué una acción se permite o se bloquea.
- La documentación refleja el comportamiento implementado.

## Criterio general

Este proyecto debe preferir una falsa alarma antes que una pérdida de datos.

Si hay dudas sobre si una sincronización es segura, el plugin debe bloquear la operación y explicar el motivo.
