"""Пересобирает assets/embedded.js из assets/fonts/*.ttf и assets/*.png.

Шрифты и картинки встраиваются в JS, чтобы сайт работал и при открытии index.html
двойным щелчком (file://). Запуск: python tools/build_assets.py
"""
import base64
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
assets = root / "assets"
fonts = {p.name: base64.b64encode(p.read_bytes()).decode() for p in sorted((assets / "fonts").glob("*.ttf"))}
images = {p.stem: "data:image/png;base64," + base64.b64encode(p.read_bytes()).decode() for p in sorted(assets.glob("*.png"))}
out = assets / "embedded.js"
out.write_text(
    "// Сгенерировано tools/build_assets.py из assets/fonts и assets/*.png: шрифты и картинки встроены,\n"
    "// чтобы сайт работал и при открытии index.html двойным щелчком (file://).\n"
    "window.HBA_ASSETS = " + json.dumps({"fonts": fonts, "images": images}) + ";\n",
    encoding="utf-8",
)
print(f"{out}: {len(fonts)} fonts, images: {', '.join(images)}")
