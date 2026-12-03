"""Inline three.js into src/game.html so index.html works offline as a single file.

Usage: python3 build.py path/to/three.min.js   (three.js r128, from npm: three@0.128.0)
"""
import pathlib, sys
here = pathlib.Path(__file__).parent
three = pathlib.Path(sys.argv[1]).read_text()
src = (here / 'src' / 'game.html').read_text()
out = src.replace('<!--THREE-->', '<script>\n' + three + '\n</script>')
(here / 'index.html').write_text(out)
print('wrote', here / 'index.html', len(out), 'bytes')
