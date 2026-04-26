# Modelo De Seguridad

El baseline es el último estado conocido como seguro: local e iCloud eran equivalentes después de una inicialización o una sincronización correcta.

Cada sincronización compara tres estados:

1. Baseline.
2. Snapshot local actual.
3. Snapshot iCloud actual.

La subida solo es segura cuando local cambió e iCloud no. La bajada solo es segura cuando iCloud cambió y local no. Si ambos lados cambiaron, el plugin bloquea porque el merge automático queda fuera del alcance y supondría riesgo de pérdida de datos.

Los borrados en el origen son destructivos porque `/MIR` borrará los archivos correspondientes en el destino. La sincronización destructiva exige escribir `SUBIR` o `BAJAR`. Si el backup antes de sincronización destructiva está activado, un fallo de backup bloquea la sincronización.

## Backups

El backup se crea solo cuando el planner marca el plan como destructivo. En la práctica, esto ocurre cuando el origen tiene archivos eliminados respecto al baseline y la dirección elegida está permitida, porque `/MIR` borraría esos archivos en el destino.

La estrategia actual copia solo los archivos del destino que van a desaparecer por esos borrados. No copia todo el vault. Esto reduce el coste para vaults con vídeos, PDFs o adjuntos grandes. Aun así, si los archivos que se van a borrar son grandes, el backup necesitará espacio para esos archivos concretos. Si no hay espacio suficiente o la copia falla, la sincronización no continúa.

El baseline nunca se actualiza antes de `robocopy`, después de un `robocopy` fallido ni después de un reescaneo posterior sospechoso.
