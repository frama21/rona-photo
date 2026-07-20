#!/usr/bin/env bash
# Bundle the six exported ONNX models into one tarball to copy back to your Mac
# and drop into the web app at public/models/. Run after `make export-all`
# (which writes to ../public/models/<name>.onnx).
set -euo pipefail
cd "$(dirname "$0")/.."   # -> training/

MODELS_DIR="../public/models"
NAMES=(denoise superres-x2 superres-x4 segment-subject segment-background segment-sky)

present=()
for n in "${NAMES[@]}"; do
  [ -f "$MODELS_DIR/$n.onnx" ] && present+=("$n.onnx")
done
if [ ${#present[@]} -eq 0 ]; then
  echo "no exported models in $MODELS_DIR — run 'make export-all' first."
  exit 1
fi

OUT="lumen-onnx-models.tgz"
tar -czf "$OUT" -C "$MODELS_DIR" "${present[@]}"
echo "wrote $(pwd)/$OUT with: ${present[*]}"
echo
echo "On your Mac (from the repo root):"
echo "  scp <user>@<gpu-box>:$(pwd)/$OUT ."
echo "  tar -xzf $OUT -C public/models/"
echo "  # the app loads /models/<name>.onnx via ONNX Runtime Web (WebGPU EP)."
