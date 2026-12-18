#!/bin/sh
set -eu
cd "$(dirname "$0")"
dest=.
if [ -f web/index.html ]; then dest=web; fi
npx --no-install esbuild src/main.js --bundle --minify --target=safari16 --outfile="$dest/app.js"
