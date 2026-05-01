# Prompt que inició el repo — Safe Manual Sync

Actúa como un desarrollador senior especializado en plugins de Obsidian, TypeScript, Node.js y automatización segura en Windows.

Vas a trabajar dentro de un repositorio ya creado en:

```text
C:\Proyectos\Safe-Manual-Sync
```

Desde WSL, el proyecto estará en:

```bash
/mnt/c/Proyectos/Safe-Manual-Sync
```

El repositorio ya contiene un `AGENTS.md`. Léelo y respétalo como guía principal del proyecto.

Quiero que crees desde cero un proyecto completo para un plugin de Obsidian Desktop enfocado en sincronización manual segura entre un vault local y una copia en iCloud Drive usando `robocopy`.

## Importante

- Quiero que generes la estructura inicial del proyecto, configuración, documentación y código base.
- No quiero una implementación apresurada ni peligrosa.
- Prioriza seguridad, claridad y prevención de pérdida de datos.
- El plugin debe estar pensado solo para Windows.
- No debe ejecutar sincronizaciones automáticamente.
- No debe usar watchers.
- No debe hacer merge automático.
- No debe modificar archivos sin una fase previa de análisis y confirmación.
- Ante cualquier duda, debe bloquear la sincronización.
- Si algo del `AGENTS.md` contradice este prompt, prioriza el criterio más conservador y seguro.

---

## Contexto del usuario

Uso Obsidian en Windows y en iOS.

En iOS uso iCloud Drive.

En Windows no quiero trabajar directamente sobre iCloud Drive porque puede provocar conflictos, duplicados o errores.

En Windows trabajo sobre un vault local y tengo una copia del vault en iCloud Drive.

Quiero sincronizar manualmente entre ambas carpetas usando `robocopy`.

Rutas por defecto:

```text
Vault local:
C:\Obsidian\Vault

Vault en iCloud:
C:\Users\jgona\iCloudDrive\Obsidian\Vault
```

---

## Objetivo funcional

Crear un plugin de Obsidian Desktop para Windows que permita sincronizar manualmente estas dos carpetas de forma segura.

El plugin debe tener dos acciones principales:

### 1. Subir a iCloud

Origen:

```text
C:\Obsidian\Vault
```

Destino:

```text
C:\Users\jgona\iCloudDrive\Obsidian\Vault
```

Dirección:

```text
local → iCloud
```

### 2. Bajar desde iCloud

Origen:

```text
C:\Users\jgona\iCloudDrive\Obsidian\Vault
```

Destino:

```text
C:\Obsidian\Vault
```

Dirección:

```text
iCloud → local
```

Debe usar `robocopy` para la copia final, con flags base:

```text
/MIR /FFT /R:1 /W:1 /XJ /NP /TEE
```

Pero `robocopy` nunca debe ejecutarse directamente sin una fase previa de análisis.

---

## Principio de diseño principal

Este plugin no debe preguntarse simplemente:

```text
¿Cómo copio una carpeta sobre otra?
```

Debe preguntarse:

```text
¿Es seguro hacer que esta carpeta reemplace a la otra ahora mismo?
```

Como `robocopy /MIR` puede borrar archivos del destino, todo el diseño debe ser conservador.

Reglas principales:

- Si el destino ha cambiado desde la última sincronización correcta, bloquear.
- Si ambos lados han cambiado desde la última sincronización correcta, bloquear.
- Si hay eliminaciones en el origen que borrarían archivos del destino, pedir aceptar un aviso destructivo adicional.
- Si `robocopy` devuelve código `>= 8`, considerar error.
- Si `robocopy` falla, no actualizar el snapshot/baseline.
- Si no hay baseline fiable, no sincronizar sin inicialización explícita.
- Si hay otra sincronización en curso, bloquear.
- Si no es Windows, desactivar funcionalidad y mostrar aviso.

---

## Nombre del proyecto

Nombre visible del plugin:

```text
Safe Manual Sync
```

ID del plugin:

```text
safe-manual-sync
```

Nombre del repo/directorio:

```text
Safe-Manual-Sync
```

Descripción:

```text
Manual, conservative Windows-only sync between a local Obsidian vault and an iCloud Drive copy using robocopy.
```

---

## Arquitectura esperada

Crea una arquitectura limpia por módulos.

Estructura sugerida:

```text
Safe-Manual-Sync/
  package.json
  tsconfig.json
  esbuild.config.mjs
  manifest.json
  versions.json
  README.md
  CHANGELOG.md
  LICENSE
  .gitignore
  AGENTS.md
  docs/
    architecture.md
    safety-model.md
    sync-flow.md
    robocopy.md
    conflict-detection.md
    development.md
    manual-testing.md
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

No hace falta que todos los módulos tengan implementación completa desde el primer commit, pero sí deben existir de forma coherente si tienen sentido.

---

## Funcionalidad inicial

Implementa una primera versión funcional pero conservadora.

Debe incluir lo siguiente.

---

## 1. Plugin básico de Obsidian

El plugin debe:

- Cargar y descargar correctamente.
- Registrar comandos:
  - `Safe Sync: Subir a iCloud`
  - `Safe Sync: Bajar desde iCloud`
  - `Safe Sync: Analizar estado`
  - `Safe Sync: Inicializar baseline`
  - `Safe Sync: Mostrar logs`
- Añadir un icono/ribbon si tiene sentido.
- Añadir una pestaña de ajustes.

---

## 2. Ajustes

Configurable desde Obsidian:

- Ruta local del vault.
- Ruta iCloud del vault.
- Ruta de backups.
- Flags adicionales de `robocopy`.
- Exclusiones de archivos.
- Exclusiones de carpetas.
- Activar/desactivar hash estricto.
- Tolerancia de `mtime` en milisegundos.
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

---

## 3. Estado persistente

Guardar estado usando la API de Obsidian, preferiblemente `loadData` / `saveData`.

El estado debe contener:

- `version`
- `localPath`
- `cloudPath`
- `lastSuccessfulSyncAt`
- `lastDirection`
- `baseline`
- `lastKnownRobocopyExitCode`
- `lastRunSummary`, opcional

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

---

## 4. Snapshot

Implementar `SnapshotService`.

Debe:

- Escanear recursivamente una carpeta.
- Devolver archivos con ruta relativa normalizada.
- Ignorar carpetas y archivos configurados.
- Ignorar por defecto:
  - `node_modules`
  - `.git`
  - `.obsidian/plugins/safe-manual-sync`
  - rutas de backup si están dentro de alguna carpeta relevante
- Evitar seguir symlinks, junctions o reparse points si es posible.
- Capturar:
  - `relativePath`
  - `size`
  - `mtimeMs`
  - `hash`, opcional si `strictHash` está activo o si se necesita confirmar un cambio.

Importante:

- Normalizar separadores a `/`.
- Tratar rutas de forma case-insensitive en Windows.
- No romperse si un archivo desaparece durante el escaneo; registrar warning y continuar si es razonable.

---

## 5. DiffEngine

Comparar:

- baseline vs local actual
- baseline vs iCloud actual

Clasificar archivos:

- `added`
- `modified`
- `deleted`
- `unchanged`

Un archivo se considera modificado si:

- existe en baseline y existe ahora
- pero cambia `size`
- o cambia `mtimeMs` más allá de la tolerancia configurada
- o cambia `hash` si se está usando hash

Debe generar un resumen por lado:

```ts
interface SideChanges {
  added: string[];
  modified: string[];
  deleted: string[];
  unchanged: string[];
  hasChanges: boolean;
}
```

---

## 6. SyncPlanner

Debe decidir si una acción se permite, se permite con confirmación o se bloquea.

Acciones:

- `upload`
- `download`

Matriz obligatoria:

| Caso | Estado | Subir a iCloud | Bajar desde iCloud |
|---|---|---|---|
| 1 | Sin baseline | Bloquear | Bloquear |
| 2 | Nada cambió | No-op | No-op |
| 3 | Solo local cambió | Permitir | Bloquear |
| 4 | Solo iCloud cambió | Bloquear | Permitir |
| 5 | Ambos cambiaron | Bloquear | Bloquear |

Además:

- Si la acción permitida incluye eliminaciones en el origen que se propagarían al destino con `/MIR`, marcar como destructiva y pedir aceptar un aviso destructivo adicional.
- Si el destino tiene cambios desde baseline, bloquear.
- Si hay conflicto de mismo archivo modificado en ambos lados, marcar conflicto fuerte.
- Si hay cambios en ambos lados aunque sean archivos diferentes, bloquear en la primera versión.

---

## 7. Flujo de subida

Subir a iCloud:

1. Verificar Windows.
2. Verificar que no hay lock activo.
3. Cargar estado.
4. Escanear local.
5. Escanear iCloud.
6. Si no hay baseline, bloquear y sugerir inicialización.
7. Calcular cambios local vs baseline.
8. Calcular cambios iCloud vs baseline.
9. Crear plan con `SyncPlanner`.
10. Si plan bloqueado, mostrar motivo y no ejecutar nada.
11. Si plan destructivo, mostrar aviso destructivo adicional.
12. Si permitido, adquirir lock.
13. Si corresponde, hacer backup.
14. Ejecutar `robocopy` local → iCloud.
15. Interpretar código de salida.
16. Si `exitCode < 8`:
    - reescanear local e iCloud
    - verificar equivalencia razonable si es posible
    - guardar nuevo baseline
    - guardar `lastSuccessfulSyncAt`
    - guardar `lastDirection = "upload"`
17. Si `exitCode >= 8`:
    - mostrar error
    - no actualizar baseline
18. Liberar lock en `finally`.

---

## 8. Flujo de bajada

Igual que subida, pero:

- Origen: iCloud
- Destino: local
- `lastDirection = "download"`

---

## 9. Inicialización de baseline

Debe haber comando:

```text
Safe Sync: Inicializar baseline
```

Comportamiento:

1. Escanear local.
2. Escanear iCloud.
3. Comparar ambos snapshots.
4. Si son equivalentes:
   - guardar baseline inicial
   - `lastDirection = "initial"`
   - mostrar éxito
5. Si no son equivalentes:
   - bloquear inicialización automática
   - mostrar resumen de diferencias
   - explicar que el usuario debe igualar carpetas manualmente o elegir una fuente de verdad en una versión futura.

Para la primera versión, no implementes una acción destructiva de “forzar local como verdad” salvo que esté muy protegida y documentada. Preferiblemente déjala como trabajo futuro.

---

## 10. RobocopyExecutor

Debe usar `child_process`.

Preferiblemente `spawn`, no `exec`, para evitar problemas con salida grande.

Debe:

- Construir comando de forma segura.
- Usar rutas correctamente.
- Emitir logs en tiempo real.
- Capturar `stdout` / `stderr`.
- Resolver con:
  - `exitCode`
  - `stdout`
  - `stderr`
  - `startedAt`
  - `endedAt`
  - `durationMs`
  - `commandDisplay`
- Tratar `exitCode === null` como error.
- Interpretar:
  - `0-7` éxito
  - `>=8` error

No actualizar baseline si hay error.

---

## 11. BackupService

Primera versión simple:

- Si el plan es destructivo y `backupBeforeDestructiveSync` está activo:
  - crear carpeta de backup con timestamp
  - copiar el destino completo o los archivos afectados
- Priorizar simplicidad y seguridad.
- Documentar claramente la estrategia.
- Si falla el backup, bloquear sync.

Ruta sugerida por defecto:

```text
C:\Obsidian\.safe-manual-sync-backups
```

Estructura:

```text
C:\Obsidian\.safe-manual-sync-backups\2026-04-26_18-30-00_upload\
```

---

## 12. LockService

Implementar:

- Lock en memoria.
- Lock file persistente en el storage del plugin o ruta de datos local.

Debe contener:

```ts
interface SyncLock {
  startedAt: string;
  direction: "upload" | "download";
  pid: number;
}
```

Si existe lock:

- bloquear por defecto
- mostrar mensaje claro
- añadir comando futuro o función segura para liberar lock antiguo, pero no liberar automáticamente salvo que sea claramente stale y esté documentado

---

## 13. Logs

Debe haber:

- `Logger` central.
- Logs visibles desde comando o vista.
- Registrar:
  - inicio de análisis
  - rutas usadas
  - resultado del diff
  - decisión del planner
  - comando `robocopy` mostrado
  - salida `robocopy`
  - exit code
  - si se actualizó baseline
  - errores

No hace falta UI perfecta, pero sí debe ser útil.

---

## Documentación obligatoria

Crea documentación extensa en `/docs`.

---

## README.md

Debe incluir:

- Qué problema resuelve.
- Por qué no trabajar directamente sobre iCloud en Windows.
- Flujo recomendado:
  1. Antes de trabajar en Windows: bajar desde iCloud.
  2. Trabajar en `C:\Obsidian\Vault`.
  3. Al terminar: subir a iCloud.
  4. En iOS: usar iCloud normalmente.
- Advertencias sobre `/MIR`.
- Cómo instalar en modo desarrollo.
- Cómo configurar rutas.
- Cómo inicializar baseline.
- Qué significan los bloqueos.
- Qué hacer si hay conflicto.
- Limitaciones.

---

## docs/architecture.md

Explicar:

- Módulos.
- Responsabilidades.
- Por qué se separan Snapshot, Diff, Planner, Executor y State.

---

## docs/safety-model.md

Explicar:

- Modelo de seguridad.
- Baseline.
- Por qué se bloquea si ambos lados cambiaron.
- Por qué no hay merge automático.
- Confirmaciones destructivas.
- Por qué no se actualiza baseline si `robocopy` falla.

---

## docs/sync-flow.md

Incluir:

- Flujos completos de upload/download.
- Diagramas en texto.
- Matriz de decisión.

---

## docs/robocopy.md

Explicar flags:

- `/MIR`
- `/FFT`
- `/R:1`
- `/W:1`
- `/XJ`
- `/NP`
- `/TEE`

Explicar códigos de salida.

Recalcar que `>=8` es error.

Explicar riesgos de `/MIR`.

---

## docs/conflict-detection.md

Explicar:

- Snapshots.
- Diff contra baseline.
- Conflictos fuertes.
- Conflictos direccionales.
- Por qué la primera versión bloquea ambos.

---

## docs/development.md

Explicar:

- Cómo instalar dependencias.
- Cómo compilar.
- Cómo enlazar a Obsidian.
- Cómo probar en un vault temporal.
- Cómo no probar nunca directamente con datos importantes al principio.
- Consideración importante: el repo puede estar en WSL bajo `/mnt/c/...`, pero las pruebas reales de `robocopy` deben hacerse desde Obsidian Desktop en Windows.

---

## docs/manual-testing.md

Incluye una checklist manual:

- Inicialización con carpetas iguales.
- Inicialización con carpetas diferentes.
- Subida cuando solo cambia local.
- Bajada cuando solo cambia iCloud.
- Bloqueo cuando cambian ambos.
- Confirmación cuando hay deletes.
- Error si no es Windows.
- Error si `robocopy` falla.
- No actualización de baseline si falla `robocopy`.
- Lock activo.
- Backup antes de operación destructiva.

---

## UI esperada

No necesito una UI compleja.

Mínimo:

- Settings tab.
- Comandos de Obsidian.
- Notices para resultados breves.
- Modal de plan antes de ejecutar.
- Modal de aviso destructivo adicional si hay acción destructiva.
- Vista o modal de logs.

Plan modal debe mostrar:

- Dirección.
- Origen.
- Destino.
- Cambios en local:
  - `added count`
  - `modified count`
  - `deleted count`
- Cambios en iCloud:
  - `added count`
  - `modified count`
  - `deleted count`
- Decisión:
  - `allowed`
  - `blocked`
  - `noop`
- Motivos de bloqueo si los hay.
- Si es destructivo.
- Lista parcial de archivos afectados, con límite razonable, por ejemplo los primeros 50.

Aviso destructivo:

- Mostrar que la operación puede borrar archivos en el destino por usar `robocopy /MIR`.
- Permitir cancelar o continuar con un botón explícito.

---

## Reglas de seguridad detalladas

### 1. Windows only

Si `process.platform !== "win32"`:

- No ejecutar `robocopy`.
- Mostrar aviso.
- Permitir quizá ver settings/logs, pero no sync.

### 2. Paths

Validar que:

- `localPath` y `cloudPath` existen.
- No son iguales.
- Una ruta no está dentro de la otra.

Ejemplo peligroso:

```text
localPath = C:\Obsidian
cloudPath = C:\Obsidian\Vault
```

También:

- Validar que ambas parecen carpetas de vault si es posible.
- No crear automáticamente carpetas principales sin confirmación.

### 3. Baseline

- Baseline solo representa el último estado conocido seguro.
- No actualizar baseline antes de `robocopy`.
- No actualizar baseline si `robocopy` falla.
- Después de `robocopy` exitoso, reescanear y guardar baseline.

### 4. Conflict detection

- Si `localChanged && cloudChanged`, bloquear.
- Si upload y `cloudChanged`, bloquear.
- Si download y `localChanged`, bloquear.
- Si no baseline, bloquear sync normal.

### 5. Deletes

- Si el origen tiene deleted files respecto al baseline, entonces `/MIR` borrará esos archivos en destino.
- Marcar plan como destructive.
- Exigir aceptar un aviso destructivo adicional.
- Hacer backup si está activado.

### 6. Robocopy

- `exitCode < 8` = success.
- `exitCode >= 8` = error.
- `exitCode === null` = error.
- `stdout`/`stderr` deben ir a logs.
- No lanzar `robocopy` si el planner bloquea.

### 7. Lock

- No permitir dos sincronizaciones simultáneas.
- Usar `try/finally` para liberar lock.
- Si hay lock persistente, bloquear y mostrar instrucciones.

---

## Calidad del código

Quiero código TypeScript claro, mantenible y razonablemente tipado.

Evita:

- funciones gigantes
- lógica de seguridad mezclada con UI
- strings mágicos repartidos
- actualizar estado desde varios sitios
- ejecutar `robocopy` desde la UI directamente
- hacer `catch` silenciosos

Prefiere:

- tipos explícitos
- servicios pequeños
- errores claros
- logs útiles
- separación entre planificación y ejecución
- funciones puras para diff/planner cuando sea posible

---

## Tests / validación

Si puedes, añade tests unitarios simples para:

- `DiffEngine`
- `SyncPlanner`
- helper de exit codes de `robocopy`
- validación de rutas

Si configurar tests es demasiado para una primera pasada, deja al menos una estructura preparada y documenta casos manuales.

Tests importantes del planner:

### 1. No baseline

- upload bloqueado
- download bloqueado

### 2. Nada cambió

- noop

### 3. Solo local cambió

- upload permitido
- download bloqueado

### 4. Solo cloud cambió

- upload bloqueado
- download permitido

### 5. Ambos cambiaron

- upload bloqueado
- download bloqueado

### 6. Delete en origen

- permitido si destino no cambió
- `destructive = true`
- `requiresStrongConfirmation = true`

---

## Entregable final

Al terminar, quiero que dejes el repo listo con:

- Proyecto inicial creado.
- `package.json` correcto.
- `manifest.json` válido para Obsidian.
- Código TypeScript compilable.
- Settings tab básica.
- Comandos registrados.
- Servicios principales creados.
- Flujo de análisis implementado.
- Flujo de sync implementado con `robocopy`, pero protegido por planner.
- Estado persistente.
- Snapshots.
- Diff.
- Planner.
- Lock.
- Logs.
- Documentación extensa.
- README completo.

También quiero que al final expliques brevemente:

- Qué has creado.
- Qué partes están completamente implementadas.
- Qué partes son conservadoras a propósito.
- Qué cosas debería revisar manualmente antes de usarlo con mi vault real.
- Cómo probarlo primero con carpetas temporales.

---

## Orden de trabajo recomendado

Sigue este orden:

1. Leer `AGENTS.md`.
2. Revisar el estado actual del repo.
3. Crear estructura del repo si falta.
4. Crear configuración básica de plugin Obsidian.
5. Crear tipos base.
6. Crear SettingsService y SettingsTab.
7. Crear StateStore.
8. Crear SnapshotService.
9. Crear DiffEngine.
10. Crear SyncPlanner.
11. Crear Logger.
12. Crear LockService.
13. Crear RobocopyExecutor.
14. Crear BackupService básico.
15. Integrar comandos en `main.ts`.
16. Crear UI mínima de plan/logs/confirmación.
17. Crear documentación.
18. Añadir tests si es razonable.
19. Ejecutar build.
20. Corregir errores TypeScript.
21. Dejar instrucciones finales.

---

## Detalle importante sobre Obsidian

Este plugin debe ser compatible con Obsidian Desktop.

No debe depender de APIs móviles.

No debe intentar funcionar en iOS.

Si Obsidian está en plataforma no Windows, debe mostrar:

```text
Safe Manual Sync solo está disponible en Windows porque depende de robocopy.
```

---

## No hacer

No implementes:

- sincronización automática
- watchers
- merge automático
- resolución automática de conflictos
- integración específica con la API de iCloud
- borrado permanente sin backup cuando el backup esté activado
- uso de `/MIR` sin preflight
- actualización de baseline si hay error
- soporte móvil
- soporte macOS/Linux

No ocultes errores.

No conviertas warnings importantes en notices superficiales.

No asumas que iCloud está estable si hay cambios detectados.

---

## Criterio de aceptación

El resultado será aceptable si:

- El plugin compila.
- Se puede instalar en Obsidian como plugin local.
- Permite configurar rutas.
- Puede inicializar baseline cuando ambas carpetas son equivalentes.
- Puede detectar cambios locales e iCloud contra baseline.
- Bloquea si ambos lados han cambiado.
- Bloquea upload si iCloud cambió.
- Bloquea download si local cambió.
- Pide aceptar un aviso destructivo adicional ante deletes.
- Ejecuta `robocopy` solo si el plan es seguro.
- Interpreta correctamente exit codes de `robocopy`.
- Guarda baseline solo tras éxito.
- Muestra logs útiles.
- Tiene documentación clara.

Empieza creando el proyecto desde cero dentro del repo actual.
