# Detección De Conflictos

Los snapshots guardan ruta relativa, tamaño, `mtime` y hash opcional. Las rutas relativas se normalizan con `/` y en Windows se comparan sin distinguir mayúsculas y minúsculas.

Un archivo se considera modificado cuando cambia el tamaño, cuando el `mtime` cambia más allá de la tolerancia configurada o cuando cambia el hash si el hash estricto está activado.

La lista `Archivos laxos con mtime` permite patrones de archivo que se copian normalmente, pero no se consideran modificados cuando solo cambia su fecha. Esta regla no es una exclusión: el archivo sigue formando parte del snapshot y se sigue enviando a `robocopy`. Si cambia el tamaño, o si el hash estricto está activo y cambia el hash, el archivo se considera modificado.

Para la planificación de subida, bajada y fusión, los cambios dentro de `.obsidian` se ignoran. Esto evita falsos positivos provocados por archivos internos que Obsidian reescribe al abrir o cerrar. `.obsidian` no se añade a las exclusiones de `robocopy`, por lo que sus archivos se siguen copiando cuando otra sincronización permitida ejecuta la réplica.

Existe un conflicto fuerte cuando el mismo archivo cambió en ambos lados. La subida y la bajada normales también bloquean cuando cambiaron archivos distintos en ambos lados, porque `robocopy /MIR` representa una dirección completa y podría sobrescribir trabajo válido.

La fusión de cambios no conflictivos trata el caso limitado de archivos distintos cambiados en ambos lados. En ese flujo, el plugin copia archivos individuales en ambos sentidos, pero bloquea si:

- El mismo archivo cambió en local e iCloud, salvo que esté dentro de `.obsidian`.
- Hay archivos eliminados en local o iCloud.
- No existe baseline fiable.
- El reescaneo final no deja ambas carpetas equivalentes.

Si el mismo archivo cambió en ambos lados pero está dentro de `.obsidian`, la fusión no se bloquea por ese archivo. Se da prioridad a la configuración local de Windows y se copia local → iCloud. La modal no muestra rutas internas de `.obsidian`; las agrupa como archivos de configuración.

La fusión de cambios no conflictivos no hace merge automático de Markdown ni intenta resolver diferencias de contenido dentro de un archivo.
