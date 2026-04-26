# Detección De Conflictos

Los snapshots guardan ruta relativa, tamaño, `mtime` y hash opcional. Las rutas relativas se normalizan con `/` y en Windows se comparan sin distinguir mayúsculas y minúsculas.

Un archivo se considera modificado cuando cambia el tamaño, cuando el `mtime` cambia más allá de la tolerancia configurada o cuando cambia el hash si el hash estricto está activado.

Existe un conflicto fuerte cuando el mismo archivo cambió en ambos lados. Esta primera versión también bloquea cuando cambiaron archivos distintos en ambos lados. Es intencionadamente conservador: cualquier edición en los dos lados puede significar que se ha roto el flujo esperado.
