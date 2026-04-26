# Desarrollo

Instalar dependencias y compilar:

```bash
npm install
npm run build
npm run test
```

Para Obsidian, coloca la carpeta del repositorio en:

```text
<vault>\.obsidian\plugins\safe-manual-sync
```

Activa los plugins de la comunidad y después activa Safe Manual Sync.

Al desarrollar desde WSL bajo `/mnt/c/...`, las compilaciones TypeScript pueden ejecutarse desde WSL sin problema. Las pruebas reales de `robocopy` deben ejecutarse desde Obsidian Desktop en Windows. Empieza con carpetas temporales, nunca con datos importantes del vault.

Carpetas temporales recomendadas para pruebas:

```text
C:\Temp\SafeSyncLocal
C:\Temp\SafeSyncCloud
```
