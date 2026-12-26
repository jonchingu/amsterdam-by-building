"""Put the two designs together as two sites that show the same data: dist/atlas and dist/speelstad.

    python scripts/build_sites.py DATA [--branch NAME] [--atlas URL] [--speelstad URL]

DATA is the folder the pipeline wrote (web/data). Each design is taken as committed on <branch>-atlas and <branch>-speelstad;
both get the same data files, compared by checksum at the end. With the two URLs each site links to the other.
"""
import argparse
import hashlib
import io
import re
import shutil
import subprocess
import tarfile
from pathlib import Path

SITES = {
    "atlas": ("Amsterdam: Atlas", "An interactive 3D map of every building in Amsterdam, drawn like a printed atlas. Click a building for its year, facts, the cafes and shops in it and what is a short walk away; watch the city or one house go up face by face; lay out running routes. Also: building age map, city history map."),
    "speelstad": ("Amsterdam: Speelstad", "An interactive 3D map of every building in Amsterdam as a bright toy city you can ride through by bike and boat. Collect stamps at cafes and museums, race running routes, turn day into night, click buildings for their year and what is nearby, watch houses go up face by face. Also: city riding game, building age map."),
}
HOME = "https://stop-token.com"   # the original site, which the about page links to


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("data", type=Path)
    a.add_argument("--branch", default="claude/tender-goldberg-irscmf")
    a.add_argument("--atlas", default="")
    a.add_argument("--speelstad", default="")
    a.add_argument("--out", type=Path, default=Path("dist"))
    o = a.parse_args()
    sums = {}
    for name, (title, about) in SITES.items():
        out = o.out / name
        shutil.rmtree(out, ignore_errors=True)
        tar = subprocess.run(["git", "archive", f"{o.branch}-{name}", "web"], check=True, capture_output=True).stdout
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            for m in t.getmembers():
                if m.isfile() and not m.name.startswith("web/data/"):
                    f = out / m.name.removeprefix("web/")
                    f.parent.mkdir(parents=True, exist_ok=True)
                    f.write_bytes(t.extractfile(m).read())
        (out / "data").mkdir()
        for f in sorted(o.data.iterdir()):
            if f.is_file() and f.suffix in (".bin", ".json"):
                shutil.copyfile(f, out / "data" / f.name)
        if (o.data / "archive").is_dir():
            shutil.copytree(o.data / "archive", out / "data" / "archive")

        page = (out / "index.html").read_text()
        page = re.sub(r"<title>.*?</title>", f'<title>{title}</title>\n<meta name="claude:search" content="{about}">', page, count=1)
        page = page.replace('href="/', f'href="{HOME}/')
        changed = '<p class="author">Made by <a'
        assert page.count(changed) == 1
        page = page.replace(changed, '<p>This is a changed version of the original map, in one of two designs over the same data.</p>\n    ' + changed)
        other = next(n for n in SITES if n != name)
        if url := getattr(o, other):
            mark = '<button class="about-open"'
            assert page.count(mark) == 1
            page = page.replace(mark, f'<a class="twin" href="{url}" target="_blank" rel="noopener">{other.capitalize()}</a>\n  {mark}')
        (out / "index.html").write_text(page)
        files = [f for f in out.rglob("*") if f.is_file()]
        sums[name] = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in (out / "data").rglob("*") if f.is_file()}
        print(name, len(files), "files,", round(sum(f.stat().st_size for f in files) / 1e6, 1), "MB")
    assert sums["atlas"] == sums["speelstad"]
    print("same data in both:", len(sums["atlas"]), "files")


if __name__ == "__main__":
    main()
