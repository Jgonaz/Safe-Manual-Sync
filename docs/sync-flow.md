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
