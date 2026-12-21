#!/usr/bin/env python3
"""Junta src/*.js dentro de src/index.template.html e gera dist/index.html (um arquivo só)."""
import pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'src'
parts = sorted(p for p in src.glob('*.js'))
only = [a for a in sys.argv[1:] if not a.startswith('-')]
if only:
    parts = [p for p in parts if any(p.name.startswith(o) for o in only)]
code = '\n'.join(f'// ---- {p.name} ----\n' + p.read_text(encoding='utf-8') for p in parts)
tpl = (src / 'index.template.html').read_text(encoding='utf-8')
out = tpl.replace('/*__CODE__*/', code.replace('</script', '<\\/script'))
dist = root / 'dist'
dist.mkdir(exist_ok=True)
(dist / 'index.html').write_text(out, encoding='utf-8')
print(f'dist/index.html: {len(out)//1024} KB, {len(parts)} arquivos')
