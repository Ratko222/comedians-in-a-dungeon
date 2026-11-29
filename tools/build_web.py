"""Production build of the app for any static host (Netlify, GitHub Pages, your own site).

python3 tools/build_web.py app dist   (or: npm run build)
"""
import json, re, shutil, subprocess, sys, time
from pathlib import Path

SITE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
ESBUILD = str(Path(__file__).resolve().parent.parent / "node_modules/.bin/esbuild")

if OUT.exists():
    shutil.rmtree(OUT)
(OUT / "js").mkdir(parents=True)

def esbuild(*args):
    return subprocess.run([ESBUILD, *args], check=True, capture_output=True, text=True)

# Scripts: one bundle per page, shared code and the PDF tools split into chunks.
esbuild(str(SITE / "js/main.js"), str(SITE / "js/join.js"), "--bundle", "--splitting", "--format=esm", "--minify",
        "--target=es2020", f"--outdir={OUT / 'js'}", "--entry-names=[name]-[hash]", "--chunk-names=chunk-[hash]",
        f"--metafile={OUT / 'meta.json'}")
meta = json.loads((OUT / "meta.json").read_text())
(OUT / "meta.json").unlink()
entry = {Path(info["entryPoint"]).name: Path(out).name for out, info in meta["outputs"].items() if info.get("entryPoint")}

# Styles
for name in ["styles.css", "join.css"]:
    esbuild(str(SITE / name), "--minify", f"--outfile={OUT / name}")

def page(name, script, css):
    html = (SITE / name).read_text()
    html = html.replace(f'<script type="module" src="js/{script}"></script>', f'<script type="module" src="js/{entry[script]}"></script>')
    html = html.replace(f'href="{css}"', f'href="{css}?v={int(time.time())}"')
    html = re.sub(r"\n\s*\n", "\n", html)
    (OUT / name).write_text(html)

page("index.html", "main.js", "styles.css")
page("join.html", "join.js", "join.css")

# Data, vendor libraries and only the images the app uses.
shutil.copytree(SITE / "data", OUT / "data")
shutil.copytree(SITE / "js/vendor", OUT / "js/vendor")
(OUT / "assets").mkdir()
for name in ["banner.webp", "banner-sm.webp", "banner-blur.webp", "favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]:
    shutil.copy(SITE / "assets" / name, OUT / "assets" / name)
shutil.copytree(SITE / "assets/characters", OUT / "assets/characters")
shutil.copytree(SITE / "assets/fonts", OUT / "assets/fonts")

shutil.copy(SITE / "manifest.webmanifest", OUT / "manifest.webmanifest")

# Service worker: precache the DM's app so the installed version works offline.
# (Only the main page registers it, so audience phones never download all this.)
skip = {"sw.js", "_headers", "version.json", "HOW-TO-HOST.txt"}
precache = ["./"] + sorted(str(f.relative_to(OUT)) for f in OUT.rglob("*") if f.is_file() and f.name not in skip)
sw = (SITE / "sw.js").read_text().replace("const PRECACHE = []; // filled in by the production build", f"const PRECACHE = {json.dumps(precache)};")
sw = sw.replace("const CACHE = 'comedians-in-a-dungeon';", f"const CACHE = 'comedians-in-a-dungeon-{time.strftime('%Y%m%d%H%M%S')}';")
(OUT / "sw.js").write_text(sw)

(OUT / "version.json").write_text(json.dumps({"version": time.strftime("%Y%m%d%H%M%S")}))
# Netlify reads this; other hosts ignore it. The version file must never be cached.
(OUT / "_headers").write_text("/version.json\n  Cache-Control: no-store\n/sw.js\n  Cache-Control: no-cache\n")

(OUT / "HOW-TO-HOST.txt").write_text("""Comedians in a Dungeon: putting it online so phones can join

If the code is on GitHub, pushing to main already publishes it to GitHub Pages.
Otherwise:

1. Go to https://app.netlify.com/drop and drag this whole folder onto the page.
2. Sign up for a free Netlify account when it offers, so the site stays online
   (sites nobody claims are deleted after about an hour).
3. Open your new https://....netlify.app address. That is the app. Open the Crowd tab:
   the QR code points at join.html on the same site, so it works straight away.

Updating: drag a new copy of this folder onto your site's "Deploys" page.
Anyone with the app open sees "Update available - tap to refresh".

Any other static host works too (GitHub Pages, your own website): upload the folder as it is.

The DM's page must stay open, with the screen on, while phones are connected:
phones talk straight to that device.
""")

total = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
print(f"{OUT}: {total / 1e6:.2f} MB, entries {entry}")
