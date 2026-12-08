#!/bin/sh
# Download what the example scripts need: FRAME at the commit the example fits used, and Natural Earth land.
# Nothing here is committed (data/raw is ignored). FRAME is MIT; Natural Earth is public domain.
set -eu
cd "$(dirname "$0")/.."
mkdir -p data/raw/naturalearth
if [ ! -d data/raw/FRAME ]; then
  git clone https://github.com/NovembreLab/FRAME data/raw/FRAME
  git -C data/raw/FRAME checkout 98abf4b
fi
if [ ! -d data/raw/naturalearth/ne_50m_land ]; then
  curl -sSLo data/raw/naturalearth/ne_50m_land.zip https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_land.zip
  unzip -oq data/raw/naturalearth/ne_50m_land.zip -d data/raw/naturalearth/ne_50m_land
fi
echo "data/raw is ready"
