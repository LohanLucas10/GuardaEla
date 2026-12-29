#!/usr/bin/env bash
# Junta o servidor e os arquivos públicos para testar na máquina ou subir.
#   bash monta.sh && uv run pywrangler dev
set -e
cd "$(dirname "$0")"
rm -rf src publico && mkdir -p src publico/static
cp entrada.py banco.py rede.py src/
cp ../{main,config,database,models,schemas,security,rate_limit}.py src/
cp -r ../routers ../services src/
find src -name __pycache__ -prune -exec rm -rf {} +
cp ../static/* publico/static/
[ -d ../../mobile/dist ] && cp -r ../../mobile/dist/. publico/ || true
