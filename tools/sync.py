"""Trae a este drive la última versión publicada de cada app. Lo ejecuta .github/workflows/actualizar.yml."""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OWNER = "Nilsonlopezdev"
STORE = f"{OWNER}/Apps-nilson"
TAG = "apps"  # publicación de este repo donde quedan los APK

# id: (repositorio, nombre del APK)
APPS = {
    "nexi": ("Nexi", "NEXI.apk"), "flipnote": ("FlipNote", "FlipNote.apk"), "echo": ("Echo", "Echo.apk"),
    "aura": ("Aura", "Aura.apk"), "silent": ("Silent", "Silent.apk"), "wikit": ("WikIT", "WikIT.apk"),
    "gengario": ("Gengario", "Gengario.apk"), "deadprice": ("DEADPRICE", "Deadprice.apk"),
    "motoreactor": ("MotoReactor", "MotoReactor.apk"), "tinygarden": ("TinyGarden", "TinyGarden.apk"),
    "spiderfinance": ("SpiderFinance", "SpiderFinance.apk"),
}
# Apps cuya versión web vive aquí y se saca del propio APK: id -> carpeta dentro del APK
WEB = {"nexi": "assets/", "silent": "assets/public/", "gengario": "assets/public/", "deadprice": "assets/public/"}


def gh(*args, token="READ_TOKEN", out=None):
    env = dict(os.environ)
    if env.get(token):
        env["GH_TOKEN"] = env[token]
    r = subprocess.run(["gh", *args], check=True, stdout=out or subprocess.PIPE, stderr=subprocess.PIPE, env=env)
    return "" if out else r.stdout.decode()


def latest(app_id, repo, apk, folder):
    """Devuelve (versión, función que descarga el APK en folder) o None si no hay ninguna."""
    if app_id == "spiderfinance":  # no publica en Releases: su APK queda como artefacto de Actions
        data = json.loads(gh("api", f"repos/{OWNER}/{repo}/actions/artifacts?name=SpiderFinance-APK&per_page=1"))
        found = [a for a in data["artifacts"] if not a["expired"]]
        if not found:
            return None
        run = str(found[0]["workflow_run"]["id"])

        def fetch():
            gh("run", "download", run, "-R", f"{OWNER}/{repo}", "-n", "SpiderFinance-APK", "-D", str(folder / "sf"))
            next((folder / "sf").glob("*.apk")).rename(folder / apk)
        return f"run-{run}", fetch
    rel = json.loads(gh("api", f"repos/{OWNER}/{repo}/releases/latest"))
    asset = next((a for a in rel["assets"] if a["name"] == apk), None)
    if not asset:
        return None

    def fetch_release():
        with open(folder / apk, "wb") as f:
            gh("api", f"repos/{OWNER}/{repo}/releases/assets/{asset['id']}", "-H", "Accept: application/octet-stream", out=f)
    return f"{rel['tag_name']}-{asset['id']}", fetch_release


def offline(dirp, name):
    files = sorted(str(p.relative_to(dirp)) for p in dirp.rglob("*") if p.is_file() and p.name != "sw.js")
    version = hashlib.sha1(b"".join((dirp / f).read_bytes() for f in files)).hexdigest()[:8]
    (dirp / "sw.js").write_text(f"""const C='{name}-{version}',F={json.dumps(['./'] + files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('{name}-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
e.respondWith(fetch(e.request).catch(()=>caches.match(e.request,{{ignoreSearch:true}})))}});
""", encoding="utf-8")


def rebuild_web(app, apk_path):
    app_id, prefix = app["id"], WEB[app["id"]]
    target = ROOT / "pwa" / app_id
    with tempfile.TemporaryDirectory() as tmp:
        new = Path(tmp) / "web"
        new.mkdir()
        with zipfile.ZipFile(apk_path) as z:
            for name in z.namelist():
                rel = name[len(prefix):]
                if (not name.startswith(prefix) or name.endswith("/") or ".." in name
                        or rel.startswith(("dexopt/", "ocr/", "cordova"))):
                    continue
                out = new / rel
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_bytes(z.read(name))
        page = new / "index.html"
        html = page.read_text(encoding="utf-8")
        if app_id != "nexi":  # NEXI ya trae su manifiesto, iconos y registro
            icon = app_id if app_id != "silent" else None
            for size in (192, 512):
                source = ROOT / "icons" / (f"{icon}-512.png" if icon and size == 512 else f"{app_id}.png")
                shutil.copy(source, new / f"icon-{size}.png")
            (new / "manifest.webmanifest").write_text(json.dumps({
                "name": app["nombre"], "short_name": app["nombre"], "start_url": "./", "scope": "./",
                "display": "standalone", "background_color": "#0e1116", "theme_color": "#0e1116",
                "icons": [{"src": f"icon-{s}.png", "sizes": f"{s}x{s}", "type": "image/png"} for s in (192, 512)]}))
            if 'rel="manifest"' not in html:
                html = html.replace("</head>", '<link rel="manifest" href="manifest.webmanifest"></head>', 1)
            end = html.rindex("</body>")
            page.write_text(html[:end] + '<script src="registrar.js"></script>' + html[end:], encoding="utf-8")
            (new / "registrar.js").write_text("if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');")
        offline(new, app_id)
        shutil.rmtree(target, ignore_errors=True)
        shutil.copytree(new, target)


def main():
    catalog = ROOT / "apps.json"
    apps = json.loads(catalog.read_text(encoding="utf-8"))
    errors = []
    for app in apps:
        if app["id"] not in APPS:
            continue
        repo, apk = APPS[app["id"]]
        try:
            with tempfile.TemporaryDirectory() as tmp:
                folder = Path(tmp)
                found = latest(app["id"], repo, apk, folder)
                if not found or found[0] == app.get("version"):
                    continue
                found[1]()
                if app["id"] in WEB:
                    rebuild_web(app, folder / apk)
                gh("release", "upload", TAG, str(folder / apk), "-R", STORE, "--clobber", token="STORE_TOKEN")
                app["apk"] = f"https://github.com/{STORE}/releases/download/{TAG}/{apk}"
                app["mb"] = round((folder / apk).stat().st_size / 1048576, 1)
                app["version"] = found[0]
                (ROOT / "apk" / apk).unlink(missing_ok=True)
                print("Actualizada:", app["nombre"], found[0])
        except (subprocess.CalledProcessError, OSError, KeyError, ValueError, StopIteration, zipfile.BadZipFile) as e:
            errors.append(f"{app['nombre']}: {(getattr(e, 'stderr', None) or b'').decode(errors='replace')[:200] or e}".strip())
    catalog.write_text(json.dumps(apps, ensure_ascii=False, indent=1), encoding="utf-8")
    for error in errors:
        print("::warning::" + error.replace("\n", " "))
    return 0


if __name__ == "__main__":
    sys.exit(main())
