"""Download what surrounds the buildings from Overture Maps (places, trees, parks, paths) into data/raw/overture/.

Overture publishes GeoParquet on a public S3 bucket; only the row groups that touch Amsterdam are read.
Licences: places CDLA-Permissive 2.0; base and transportation themes ODbL (OpenStreetMap contributors).
"""
import os
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq

RELEASE = "2026-12-16.0"
BBOX = (4.72, 52.27, 5.09, 52.44)  # lon, lat
OUT = Path("data/raw/overture")
WANTED = [("places", "place"), ("base", "land"), ("base", "land_use"), ("base", "water"), ("base", "infrastructure"),
          ("transportation", "segment"), ("divisions", "division_area"), ("buildings", "building")]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"))
    x = lambda k: pc.field("bbox", k)
    inside = (x("xmin") < BBOX[2]) & (x("xmax") > BBOX[0]) & (x("ymin") < BBOX[3]) & (x("ymax") > BBOX[1])
    for theme, kind in WANTED:
        path = OUT / f"{kind}.parquet"
        if path.exists():
            continue
        table = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}/", filesystem=s3).to_table(filter=inside)
        pq.write_table(table, path)
        print(f"{kind:15s} {table.num_rows}")


if __name__ == "__main__":
    main()
