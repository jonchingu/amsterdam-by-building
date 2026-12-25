"""Download the city's hospitality permits (every licensed cafe, bar and restaurant) into data/raw/horeca.json.

Gemeente Amsterdam, https://api.data.amsterdam.nl/v1/horeca/ : name, address, type, permitted hours, terrace. Updated daily.
"""
import datetime
import json
from pathlib import Path

import requests

URL = "https://api.data.amsterdam.nl/v1/horeca/exploitatievergunning"
OUT = Path("data/raw/horeca.json")
SIZE = 1000


def main():
    rows, page = [], 1
    while True:
        r = requests.get(URL, params=dict(_pageSize=SIZE, _format="json", page=page), timeout=90)
        r.raise_for_status()
        got = r.json()["_embedded"]["exploitatievergunning"]
        rows += got
        page += 1
        if len(got) < SIZE:
            break
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dict(fetched=datetime.date.today().isoformat(), rows=rows), ensure_ascii=False))
    print(len(rows), "permits")


if __name__ == "__main__":
    main()
