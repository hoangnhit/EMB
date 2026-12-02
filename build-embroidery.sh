#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/embroidery-studio"
fetch() {
  local file="$1" url="$2" hash="$3"
  if ! echo "$hash  $file" | sha256sum --check --status; then
    curl --fail --location --retry 3 "$url" --output "$file"
    echo "$hash  $file" | sha256sum --check
  fi
}
py=https://cdn.jsdelivr.net/pyodide/v0.27.7/full
fetch engine/pyodide.asm.js "$py/pyodide.asm.js" 6b4c90de5b7172873f04f21884d0e9d2274e305fe32116558fe3e4fbe3618d51
fetch engine/pyodide.asm.wasm "$py/pyodide.asm.wasm" a50dd1843f805a0b7c45b61037ee0d7b26dfe85efe0e18ef95a34ad24e401f5f
fetch engine/python_stdlib.zip "$py/python_stdlib.zip" 16611534726e5d8ac2bd8f926410b2dcb8d6f49aa24913463533b457a2115c16
fetch ocr/tesseract-core-lstm.wasm https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/tesseract-core-lstm.wasm 66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3
fetch ocr/eng.traineddata https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/eng.traineddata 7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2
gzip -cn ocr/eng.traineddata > ocr/eng.traineddata.gz
rm ocr/eng.traineddata
for file in *.js engine/worker.js; do node --input-type=module --check < "$file"; done
test -s index.html
