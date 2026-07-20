#!/usr/bin/env bash
# Download + arrange datasets under training/data/ in the FLAT layout the
# lumen_ai_engine datasets expect:
#   data/superres/HR/                          (DIV2K HR — super-resolution)
#   data/denoise/clean/  -> ../superres/HR     (denoise reuses clean HR)
#   data/segmentation/subject/{images,masks}/  (DUTS-TR saliency)
#   data/segmentation/background/{images,masks}/ (inverted subject masks)
#   data/segmentation/sky/{images,masks}/      (ADE20K sky, class 3)
# Idempotent: skips a dataset whose target dir already has files.
# Needs: curl, unzip, and a python with numpy+pillow (the .venv works).
set -euo pipefail
cd "$(dirname "$0")/.."   # -> training/

PYBIN="./.venv/bin/python"; [ -x "$PYBIN" ] || PYBIN="python3"
mkdir -p data && cd data

fetch() { if [ -f "$2" ]; then echo "  have $2"; else echo "  downloading $2 …"; curl -L --fail --retry 3 -o "$2" "$1"; fi; }
have() { [ -d "$1" ] && [ -n "$(ls -A "$1" 2>/dev/null)" ]; }

# --------------------------------------------------------------------------- #
# DIV2K -> superres/HR  (+ denoise/clean symlink)
# --------------------------------------------------------------------------- #
if have superres/HR; then
  echo "[DIV2K] already present"
else
  echo "[DIV2K] fetching 800 train + 100 val HR photos (~4 GB)…"
  fetch https://data.vision.ee.ethz.ch/cvl/DIV2K/DIV2K_train_HR.zip DIV2K_train_HR.zip
  fetch https://data.vision.ee.ethz.ch/cvl/DIV2K/DIV2K_valid_HR.zip DIV2K_valid_HR.zip
  unzip -q -o DIV2K_train_HR.zip
  unzip -q -o DIV2K_valid_HR.zip
  mkdir -p superres/HR
  mv DIV2K_train_HR/*.png superres/HR/
  mv DIV2K_valid_HR/*.png superres/HR/
  rmdir DIV2K_train_HR DIV2K_valid_HR
  rm -f DIV2K_train_HR.zip DIV2K_valid_HR.zip
fi
mkdir -p denoise
[ -e denoise/clean ] || ln -s ../superres/HR denoise/clean

# --------------------------------------------------------------------------- #
# DUTS-TR -> segmentation/subject/{images,masks}
# --------------------------------------------------------------------------- #
if have segmentation/subject/images; then
  echo "[DUTS] already present"
else
  echo "[DUTS] fetching DUTS-TR (~10.5k images, ~600 MB)…"
  fetch http://saliencydetection.net/duts/download/DUTS-TR.zip DUTS-TR.zip
  unzip -q -o DUTS-TR.zip
  mkdir -p segmentation/subject/images segmentation/subject/masks
  cp DUTS-TR/DUTS-TR-Image/*.jpg segmentation/subject/images/
  cp DUTS-TR/DUTS-TR-Mask/*.png  segmentation/subject/masks/
  rm -rf DUTS-TR DUTS-TR.zip
fi

# --------------------------------------------------------------------------- #
# Background = inverse of subject saliency masks
# --------------------------------------------------------------------------- #
if have segmentation/background/images; then
  echo "[background] already present"
elif have segmentation/subject/images; then
  echo "[background] deriving from subject (inverted)…"
  "$PYBIN" ../scripts/make_background_masks.py segmentation/subject segmentation/background
fi

# --------------------------------------------------------------------------- #
# ADE20K -> segmentation/sky/{images,masks}  (class 3)
# --------------------------------------------------------------------------- #
if have segmentation/sky/images; then
  echo "[ADE20K/sky] already present"
else
  echo "[ADE20K/sky] fetching ADEChallengeData2016 (~1 GB) and extracting sky…"
  fetch http://data.csail.mit.edu/places/ADEchallenge/ADEChallengeData2016.zip ADEChallengeData2016.zip
  unzip -q -o ADEChallengeData2016.zip
  "$PYBIN" ../scripts/make_sky_masks.py ADEChallengeData2016 segmentation/sky
  rm -rf ADEChallengeData2016 ADEChallengeData2016.zip
fi

echo
echo "datasets ready under training/data/:"
du -sh superres segmentation 2>/dev/null || true
