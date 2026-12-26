"""Put the two designs together as one site: dist/atlas/ and dist/speelstad/, which both read dist/data/.

    python scripts/build_sites.py DATA [--branch NAME] [--out DIR]

DATA is the folder the pipeline wrote (web/data). Each design is taken as committed on <branch>-atlas and <branch>-speelstad.
The result is plain files for any static host; vercel.json in it is for Vercel (`vercel deploy dist --prod`).
"""
import argparse
import io
import json
import re
import shutil
import subprocess
import tarfile
from pathlib import Path

SITES = {
    "atlas": "Amsterdam: Atlas",
    "speelstad": "Amsterdam: Speelstad",
}
HOME = "https://stop-token.com"   # the original site, which the about page links to


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("data", type=Path)
    a.add_argument("--branch", default="claude/tender-goldberg-irscmf")
    a.add_argument("--out", type=Path, default=Path("dist"))
    o = a.parse_args()
    for name in [*SITES, "data"]:
        shutil.rmtree(o.out / name, ignore_errors=True)
    for name, title in SITES.items():
        out = o.out / name
        tar = subprocess.run(["git", "archive", f"{o.branch}-{name}", "web"], check=True, capture_output=True).stdout
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            for m in t.getmembers():
                if m.isfile() and not m.name.startswith("web/data/"):
                    f = out / m.name.removeprefix("web/")
                    f.parent.mkdir(parents=True, exist_ok=True)
                    f.write_bytes(t.extractfile(m).read())
        # One copy of the data for both, so a visitor who changes design has it already.
        for f in out.glob("*.js"):
            f.write_text(re.sub(r"""(['"`])data/""", r"\1../data/", f.read_text()))

        page = (out / "index.html").read_text()
        page = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", page, count=1)
        page = page.replace('href="/', f'href="{HOME}/')
        changed = '<p class="author">Made by <a'
        assert page.count(changed) == 1
        page = page.replace(changed, '<p>This is a changed version of the original map, in one of two designs over the same data.</p>\n    ' + changed)
        other = next(n for n in SITES if n != name)
        mark = '<button class="about-open"'
        assert page.count(mark) == 1
        page = page.replace(mark, f'<a class="twin" href="../{other}/">{other.capitalize()}</a>\n  {mark}')
        (out / "index.html").write_text(page)

    data = o.out / "data"
    data.mkdir(parents=True)
    for f in sorted(o.data.iterdir()):
        if f.is_file() and f.suffix in (".bin", ".json"):
            shutil.copyfile(f, data / f.name)
    if (o.data / "archive").is_dir():
        shutil.copytree(o.data / "archive", data / "archive")
    (o.out / "vercel.json").write_text(json.dumps({
        "trailingSlash": True,             # the pages use relative paths: /atlas has to become /atlas/
        "redirects": [{"source": "/", "destination": "/speelstad/", "permanent": False}],
        "headers": [{"source": "/data/(.*)", "headers": [{"key": "Cache-Control", "value": "public, max-age=3600, stale-while-revalidate=86400"}]}],
    }, indent=2) + "\n")
    files = [f for f in o.out.rglob("*") if f.is_file()]
    print(len(files), "files,", round(sum(f.stat().st_size for f in files) / 1e6, 1), "MB in", o.out)


if __name__ == "__main__":
    main()
