"""Bundle the app into one HTML file that works offline (double-click to open).

python3 tools/build_offline.py app dist-offline/comedians-in-a-dungeon.html   (or: npm run offline)
"""
import base64, json, re, subprocess, sys
from pathlib import Path

SITE = Path(sys.argv[1])
OUT = Path(sys.argv[2])
ESBUILD = str(Path(__file__).resolve().parent.parent / "node_modules/.bin/esbuild")

def script_json(value):
    # Safe to place inside <script>: no closing tags, no line separators.
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")

def inline_js(code):
    return code.replace("</script", "<\\/script")

bundle = subprocess.run([ESBUILD, str(SITE / "js/main.js"), "--bundle", "--format=iife", "--minify", "--target=es2020"],
                        check=True, capture_output=True, text=True).stdout

data = {f"data/{name}": json.loads((SITE / "data" / name).read_text()) for name in ["rules.json", "compendium-index.json", "compendium-text.json", "house.json"]}
assets = {}
USED = {"banner.webp", "banner-blur.webp", "favicon.svg"}
for path in sorted((SITE / "assets").rglob("*")):
    if path.suffix in {".webp", ".jpg", ".png", ".svg", ".ttf"} and (path.name in USED or path.parent.name in {"characters", "fonts"}):
        mime = {"webp": "image/webp", "jpg": "image/jpeg", "png": "image/png", "svg": "image/svg+xml", "ttf": "font/ttf"}[path.suffix[1:]]
        assets[str(path.relative_to(SITE))] = f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"

html = (SITE / "index.html").read_text()
css = (SITE / "styles.css").read_text()
html = html.replace('<link rel="stylesheet" href="styles.css">', f"<style>\n{css}\n</style>")
html = re.sub(r'\s*<link rel="(preload|manifest|apple-touch-icon)"[^>]*>', "", html)
html = html.replace('href="assets/favicon.svg"', f'href="{assets["assets/favicon.svg"]}"')
html = html.replace('  <script type="module" src="js/main.js"></script>\n', "")
html = re.sub(r'src="assets/banner.webp" srcset="[^"]*" sizes="[^"]*"', lambda m: f'src="{assets["assets/banner.webp"]}"', html)
assert 'srcset="assets' not in html
css_url = "url('assets/banner-blur.webp')"
assert css_url in html
html = html.replace(css_url, f"url('{assets['assets/banner-blur.webp']}')")

scripts = "\n".join([
    f"<script>window.__OFFLINE__ = {{ data: {script_json(data)}, assets: {script_json(assets)} }};</script>",
    f"<script>{inline_js((SITE / 'js/vendor/jspdf.umd.min.js').read_text())}</script>",
    f"<script>{inline_js((SITE / 'js/vendor/qrcode.js').read_text())}</script>",
    f"<script>{inline_js((SITE / 'js/vendor/peerjs.min.js').read_text())}</script>",
    f"<script>{inline_js((SITE / 'js/vendor/pdf-lib.min.js').read_text())}</script>",
    f"<script>{inline_js(bundle)}</script>",
])
html = html.replace("</body>", f"{scripts}\n</body>")
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(html)
print(OUT, round(OUT.stat().st_size / 1e6, 2), "MB")
