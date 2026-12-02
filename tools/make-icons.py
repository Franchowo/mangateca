#!/usr/bin/env python3
"""Genera los PNG del icono y el favicon.ico a partir de icon.svg y favicon.svg.

Usa Chrome o Edge en modo sin ventana para dibujar cada SVG al tamaño exacto (no hace falta instalar nada más)
y Pillow para montar el favicon.ico. Ejecuta: python tools/make-icons.py
"""
import os, pathlib, shutil, subprocess, tempfile
from urllib.parse import quote
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent
icon = (root / 'icon.svg').read_text(encoding='utf-8')
fav = (root / 'favicon.svg').read_text(encoding='utf-8')
# Versión «maskable» y de iOS: fondo a sangre, sin esquinas redondeadas (cada sistema recorta su propia forma).
full = icon.replace(' rx="112"', '', 1)
assert full != icon, 'icon.svg ha cambiado: revisa el rectángulo de fondo'

BROWSERS = [r'C:\Program Files\Google\Chrome\Application\chrome.exe',
            r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
            shutil.which('chromium') or '', shutil.which('google-chrome') or '']
browser = next((b for b in BROWSERS if b and os.path.exists(b)), None)
assert browser, 'No encuentro Chrome ni Edge'

def render(svg, size, out):
    with tempfile.TemporaryDirectory() as tmp:
        page = pathlib.Path(tmp) / 'i.html'
        page.write_text('<!doctype html><html><body style="margin:0;background:transparent">'
                        f'<img src="data:image/svg+xml;charset=utf-8,{quote(svg)}" '
                        f'width="{size}" height="{size}" style="display:block"></body></html>', encoding='utf-8')
        shot = pathlib.Path(tmp) / 's.png'
        subprocess.run([browser, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                        '--default-background-color=00000000', f'--window-size={size},{size}',
                        f'--screenshot={shot}', page.as_uri()], check=True, capture_output=True, timeout=60)
        Image.open(shot).convert('RGBA').crop((0, 0, size, size)).save(out, optimize=True)
    print('  ', out.relative_to(root), f'{size}×{size}')

icons = root / 'icons'
icons.mkdir(exist_ok=True)
render(icon, 192, icons / 'icon-192.png')
render(icon, 512, icons / 'icon-512.png')
render(full, 512, icons / 'icon-maskable-512.png')
render(full, 180, icons / 'apple-touch-icon.png')
tmp16, tmp32, tmp48 = icons / '_16.png', icons / '_32.png', icons / '_48.png'
for s, f in [(16, tmp16), (32, tmp32), (48, tmp48)]:
    render(fav, s, f)
Image.open(tmp48).save(root / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)],
                       append_images=[Image.open(tmp16), Image.open(tmp32)])
for f in (tmp16, tmp32, tmp48):
    f.unlink()
print('   favicon.ico 16/32/48')
