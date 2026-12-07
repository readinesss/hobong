"""Generate public regional DEM samples. Never reads any player coordinates or records."""
import json
import math
import re
import sys
from pathlib import Path
import numpy as np
import rasterio
from rasterio.windows import Window

SOURCE = "Copernicus GLO-30 (2021 AWS distribution; DSM includes buildings and vegetation)"
ATTRIBUTION = "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved"
SIZE = 17
STEP = 250
ROOT = Path(__file__).resolve().parents[1]
regions = re.findall(r"id: '([a-z]+)', name: '[^']+', lat: ([0-9.]+), lon: ([0-9.]+)", (ROOT / "src/world/geo/region.ts").read_text())
assert len(regions) == 17 and len({r[0] for r in regions}) == 17

def tile(lat, lon):
    return f"Copernicus_DSM_COG_10_N{math.floor(lat):02d}_00_E{math.floor(lon):03d}_00_DEM"

def sample_region(id, lat, lon):
    heights = [None] * (SIZE * SIZE)
    groups = {}
    for y in range(SIZE):
        for x in range(SIZE):
            north = (SIZE // 2 - y) * STEP
            east = (x - SIZE // 2) * STEP
            a = lat + north / 111320
            b = lon + east / (111320 * math.cos(math.radians(lat)))
            groups.setdefault(tile(a, b), []).append((y * SIZE + x, a, b))
    for name, points in groups.items():
        url = f"https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif"
        with rasterio.open(url) as ds:
            if ds.crs is None or ds.crs.to_epsg() != 4326:
                raise ValueError("unexpected DEM CRS")
            idx = [ds.index(b, a) for _, a, b in points]
            r0 = min(r for r, c in idx)
            c0 = min(c for r, c in idx)
            r1 = max(r for r, c in idx)
            c1 = max(c for r, c in idx)
            data = ds.read(1, window=Window(c0, r0, c1 - c0 + 1, r1 - r0 + 1), masked=True)
            for (i, _, _), (r, c) in zip(points, idx, strict=True):
                value = data[r - r0, c - c0]
                if np.ma.is_masked(value) or not np.isfinite(value) or not -500 <= value <= 9000:
                    raise ValueError(f"invalid DEM at {id} index {i}")
                heights[i] = round(float(value))
    if any(v is None for v in heights):
        raise ValueError("missing sample")
    print(id, min(heights), max(heights), flush=True)
    return {"id": id, "lat": lat, "lon": lon, "heights": heights}

def main():
    out = Path(sys.argv[1])
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="3", GDAL_HTTP_TIMEOUT="30"):
        patches = [sample_region(id, float(lat), float(lon)) for id, lat, lon in regions]
    if len(patches) != 17:
        raise ValueError("missing region")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"version": 1, "source": SOURCE, "attribution": ATTRIBUTION, "size": SIZE, "spacingMeters": STEP, "patches": patches}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

if __name__ == "__main__":
    main()
