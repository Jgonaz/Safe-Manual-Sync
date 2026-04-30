# Flujo De Sincronización

Subida:

```text
validar Windows
validar rutas
comprobar lock
cargar estado
escanear local e iCloud
calcular diff contra baseline
planificar subida
bloquear si iCloud cambió o si ambos lados cambiaron
confirmar borrados destructivos
adquirir lock
hacer backup del destino si corresponde
ejecutar robocopy local -> iCloud
si exit code < 8, reescanear y actualizar baseline
liberar lock
```

La bajada usa el mismo flujo con origen y destino invertidos.

Matriz de decisión:

| Estado | Subida | Bajada |
|---|---|---|
| Sin baseline | Bloquear | Bloquear |
| Nada cambió | No-op | No-op |
| Solo cambió local | Permitir | Bloquear |
| Solo cambió iCloud | Bloquear | Permitir |
| Ambos cambiaron | Bloquear | Bloquear |

## Fusión De Cambios No Conflictivos

La fusión de cambios no conflictivos es un flujo separado de la subida y la bajada. Está activada por defecto y puede desactivarse desde ajustes.

Se permite solo cuando:

- Existe baseline.
- Local e iCloud tienen cambios desde el baseline.
- Los archivos cambiados en local y en iCloud no se solapan, salvo conflictos dentro de `.obsidian`.
- No hay borrados en ninguno de los dos lados.

Flujo:

```text
validar Windows
validar rutas
comprobar lock
cargar estado
escanear local e iCloud
calcular diff contra baseline
planificar copias por archivo
si el mismo archivo cambió en ambos lados y está dentro de .obsidian, usar local Windows -> iCloud
bloquear si el mismo archivo cambió en ambos lados fuera de .obsidian
bloquear si hay borrados
mostrar plan
adquirir lock
hacer backup selectivo de archivos que se van a sobrescribir
copiar archivos local -> iCloud e iCloud -> local
reescanear
actualizar baseline solo si ambas carpetas quedan equivalentes
liberar lock
```

Este flujo no usa `robocopy /MIR` y no hace merge de contenido. Si dos versiones del mismo archivo cambiaron fuera de `.obsidian`, se bloquea. Si el conflicto está dentro de `.obsidian`, se copia la versión local de Windows hacia iCloud.
