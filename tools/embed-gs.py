#!/usr/bin/env python3
"""Copia apps-script/Code.gs dentro de index.html (bloque <script id="gsCode">)."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
gs = (root / 'apps-script' / 'Code.gs').read_text(encoding='utf-8')
html_path = root / 'index.html'
html = html_path.read_text(encoding='utf-8')
new, n = re.subn(r'(<script type="text/plain" id="gsCode">\n).*?(</script>)', lambda m: m.group(1) + gs + m.group(2), html, flags=re.S)
assert n == 1, 'No se encontró el bloque gsCode'
html_path.write_text(new, encoding='utf-8', newline='\n')  # sin CRLF en Windows
print('Code.gs incrustado en index.html')
