# Robocopy

Flags base:

- `/MIR`: replica origen en destino, incluyendo borrados.
- `/FFT`: usa una tolerancia de timestamps compatible con precisión de tipo FAT.
- `/R:1`: un reintento.
- `/W:1`: un segundo entre reintentos.
- `/XJ`: excluye junction points.
- `/NP`: desactiva el ruido del porcentaje de progreso.
- `/TEE`: escribe salida en el flujo de consola/log.

Los códigos de salida `0` a `7` se tratan como éxito. El código de salida `8` o mayor se trata como error. `null` también se trata como error.

El riesgo es `/MIR`: si al origen le faltan archivos, el destino perderá esos archivos. Safe Manual Sync solo invoca `robocopy` después del análisis de snapshots y la aprobación del planner.
