# Mis apps

Drive de apps (APK y PWA), publicado con GitHub Pages.

## Publicar
El repositorio debe ser público. Settings → Pages → Deploy from a branch → `main` / root.

## Contador de visitas y descargas (en la laptop)
Clónalo al lado de FlipNote:

```bash
git clone https://github.com/Nilsonlopezdev/Apps-nilson
cd Apps-nilson
bash apps.sh instalar
bash apps.sh publicar
cd ../FlipNote && git pull && bash panel.sh instalar
```

Guarda: fecha, tipo de equipo, app y un número al azar por navegador. No guarda nombres ni IP.

## Actualización automática
Cada hora (o en Actions → Actualizar apps → Run workflow) se trae el último APK de cada app.
Necesita el secreto `APPS_TOKEN`: token de GitHub de solo lectura (Contents y Actions) para los repos de las apps.
Una app nueva se agrega en `apps.json` y en `APPS` de `tools/sync.py`.
