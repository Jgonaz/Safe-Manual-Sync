# Modelo De Seguridad

El baseline es el último estado conocido como seguro: local e iCloud eran equivalentes después de una inicialización o una sincronización correcta.

Cada sincronización compara tres estados:

1. Baseline.
2. Snapshot local actual.
3. Snapshot iCloud actual.

La subida solo es segura cuando local cambió e iCloud no. La bajada solo es segura cuando iCloud cambió y local no. Si ambos lados cambiaron, el plugin bloquea porque el merge automático queda fuera del alcance y supondría riesgo de pérdida de datos.

Los borrados en el origen son destructivos porque `/MIR` borrará los archivos correspondientes en el destino. La sincronización destructiva exige escribir `SUBIR` o `BAJAR`. Si el backup antes de sincronización destructiva está activado, un fallo de backup bloquea la sincronización.

El baseline nunca se actualiza antes de `robocopy`, después de un `robocopy` fallido ni después de un reescaneo posterior sospechoso.
