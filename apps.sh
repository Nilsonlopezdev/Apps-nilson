#!/usr/bin/env bash
# Uso: ./apps.sh instalar | publicar | actualizar | estado | registro | detener
set -euo pipefail
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
PORT="${PORT:-8097}"
UNIT="$HOME/.config/systemd/user/apps.service"
cd "$DIR"

case "${1:-}" in
  instalar)
    mkdir -p data "$(dirname "$UNIT")"; chmod 700 data
    cat > "$UNIT" <<UNITEOF
[Unit]
Description=Contador del drive de apps
After=network.target

[Service]
WorkingDirectory=$DIR
Environment=PORT=$PORT HOST=127.0.0.1
ExecStart=/usr/bin/env python3 "$DIR/server/server.py"
Restart=on-failure

[Install]
WantedBy=default.target
UNITEOF
    systemctl --user daemon-reload
    systemctl --user enable apps
    systemctl --user restart apps
    echo "Listo. Ahora: ./apps.sh publicar" ;;
  publicar)   sudo tailscale funnel --bg --https=8443 --set-path=/apps "http://127.0.0.1:$PORT"; tailscale funnel status ;;
  actualizar) git pull --ff-only; bash "$DIR/apps.sh" instalar ;;
  estado)     systemctl --user status apps --no-pager ;;
  registro)   journalctl --user -u apps -n 100 --no-pager ;;
  detener)    systemctl --user stop apps ;;
  *)          sed -n '2p' "$0" ;;
esac
