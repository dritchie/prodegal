#!/usr/bin/env bash
# Linux x86_64. Installs only into this project's ignored state directory.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p state/tools
cd state/tools
if [ ! -x uv ]; then
  curl -fsSL --retry 3 -o uv.whl https://files.pythonhosted.org/packages/3c/02/3b4eb5ec9e7fa1dc7d195a09e46dbc828ba671f728d7fe257ae6ec77c7b5/uv-0.13.15-py3-none-manylinux2014_x86_64.manylinux_2_17_x86_64.whl
  echo '58264a947daa2a6da71cd7d63542c0cb3369e70aec905fa13d936d7c67c93b28  uv.whl' | sha256sum -c -
  python3 -c "import zipfile,pathlib; z=zipfile.ZipFile('uv.whl');pathlib.Path('uv').write_bytes(z.read(next(n for n in z.namelist() if n.endswith('/uv'))))"
  chmod 755 uv
fi
if [ ! -x node-v22.16.0-linux-x64/bin/node ]; then
  base=https://nodejs.org/dist/v22.16.0
  file=node-v22.16.0-linux-x64.tar.xz
  curl -fsSL --retry 3 "$base/$file" -o "$file"
  curl -fsSL --retry 3 "$base/SHASUMS256.txt" | grep "  $file$" | sha256sum -c -
  tar xf "$file"
fi
cd ../..
source env.sh
if [ ! -x state/venv/bin/python ]; then
    uv venv --python 3.12 state/venv
fi
exec bash setup.sh
