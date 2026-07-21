#!/usr/bin/env bash
# Download + arrange datasets under training/data/ with a held-out train/val split
# (needed to detect overfitting). Layout matches the lumen_ai_engine datasets:
#   data/superres/{train,val}/HR/               (DIV2K [+Flickr2K] HR)
#   data/denoise/{train,val}/clean/ -> ../superres/{train,val}/HR
#   data/segmentation/subject/{train,val}/{images,masks}/    (DUTS-TR, 90/10)
#   data/segmentation/background/{train,val}/{images,masks}/ (inverted subject)
#   data/segmentation/sky/{train,val}/{images,masks}/        (ADE20K sky, class 3)
# Idempotent; needs curl, unzip, tar and a python with numpy+pillow (the .venv).
set -euo pipefail
cd "$(dirname "$0")/.."   # -> training/

PYBIN="$PWD/.venv/bin/python"; [ -x "$PYBIN" ] || PYBIN="python3"
mkdir -p data && cd data

fetch() { if [ -f "$2" ]; then echo "  have $2"; else echo "  downloading $2 …"; curl -L --fail --retry 3 -o "$2" "$1"; fi; }
have() { [ -d "$1" ] && [ -n "$(ls -A "$1" 2>/dev/null)" ]; }

# --------------------------------------------------------------------------- #
# DIV2K (+ optional Flickr2K) -> superres/{train,val}/HR  (+ denoise symlinks)
# --------------------------------------------------------------------------- #
if have superres/train/HR; then
  echo "[DIV2K] already present"
else
  echo "[DIV2K] fetching 800 train + 100 val HR (~4 GB)…"
  fetch https://data.vision.ee.ethz.ch/cvl/DIV2K/DIV2K_train_HR.zip DIV2K_train_HR.zip
  fetch https://data.vision.ee.ethz.ch/cvl/DIV2K/DIV2K_valid_HR.zip DIV2K_valid_HR.zip
  unzip -q -o DIV2K_train_HR.zip && unzip -q -o DIV2K_valid_HR.zip
  mkdir -p superres/train/HR superres/val/HR
  mv DIV2K_train_HR/*.png superres/train/HR/
  mv DIV2K_valid_HR/*.png superres/val/HR/
  rmdir DIV2K_train_HR DIV2K_valid_HR; rm -f DIV2K_train_HR.zip DIV2K_valid_HR.zip

  echo "[Flickr2K] fetching (~2.6 GB, +2650 HR for train)…"
  if fetch https://cv.snu.ac.kr/research/EDSR/Flickr2K.tar Flickr2K.tar; then
    tar -xf Flickr2K.tar && mv Flickr2K/Flickr2K_HR/*.png superres/train/HR/ && rm -rf Flickr2K Flickr2K.tar
  else
    echo "  (Flickr2K unavailable — continuing with DIV2K only)"
  fi
fi
mkdir -p denoise/train denoise/val
[ -e denoise/train/clean ] || ln -s ../../superres/train/HR denoise/train/clean
[ -e denoise/val/clean ]   || ln -s ../../superres/val/HR   denoise/val/clean

# --------------------------------------------------------------------------- #
# DUTS-TR -> segmentation/subject/{train,val} (90/10)
# --------------------------------------------------------------------------- #
if have segmentation/subject/train/images; then
  echo "[DUTS] already present"
else
  echo "[DUTS] fetching DUTS-TR (~10.5k, ~600 MB)…"
  fetch http://saliencydetection.net/duts/download/DUTS-TR.zip DUTS-TR.zip
  unzip -q -o DUTS-TR.zip
  for s in train val; do mkdir -p segmentation/subject/$s/images segmentation/subject/$s/masks; done
  i=0
  for img in DUTS-TR/DUTS-TR-Image/*.jpg; do
    base="$(basename "$img" .jpg)"; msk="DUTS-TR/DUTS-TR-Mask/$base.png"
    [ -f "$msk" ] || continue
    if [ $((i % 10)) -eq 0 ]; then s=val; else s=train; fi   # ~10% held out
    cp "$img" "segmentation/subject/$s/images/"; cp "$msk" "segmentation/subject/$s/masks/"
    i=$((i+1))
  done
  rm -rf DUTS-TR DUTS-TR.zip
fi

# --------------------------------------------------------------------------- #
# Background = inverse of subject masks (both splits)
# --------------------------------------------------------------------------- #
if have segmentation/background/train/images; then
  echo "[background] already present"
elif have segmentation/subject/train/images; then
  echo "[background] deriving from subject (inverted)…"
  "$PYBIN" ../scripts/make_background_masks.py segmentation/subject segmentation/background
fi

# --------------------------------------------------------------------------- #
# ADE20K -> segmentation/sky/{train,val} (class 3)
# --------------------------------------------------------------------------- #
if have segmentation/sky/train/images; then
  echo "[ADE20K/sky] already present"
else
  echo "[ADE20K/sky] fetching ADEChallengeData2016 (~1 GB) and extracting sky…"
  fetch http://data.csail.mit.edu/places/ADEchallenge/ADEChallengeData2016.zip ADEChallengeData2016.zip
  unzip -q -o ADEChallengeData2016.zip
  "$PYBIN" ../scripts/make_sky_masks.py ADEChallengeData2016 segmentation/sky
  rm -rf ADEChallengeData2016 ADEChallengeData2016.zip
fi

echo
echo "datasets ready (train/val split) under training/data/:"
du -sh superres segmentation 2>/dev/null || true
