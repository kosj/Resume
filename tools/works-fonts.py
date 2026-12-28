"""works/ 페이지에 쓰인 글자만 담은 작은 글꼴을 만든다. 글을 고친 뒤 다시 돌린다.
없는 글자는 works.css의 Pretendard 전체 글꼴이 대신하므로, 돌리지 않아도 글은 보인다.

  pip install fonttools brotli
  python3 tools/works-fonts.py <BlackHanSans-Regular.ttf>
"""
import re
import sys
from pathlib import Path

from fontTools import subset

root = Path(__file__).resolve().parent.parent
page = root / 'works'
text = re.sub(r'<(script|style)[\s\S]*?</\1>', '', (page / 'index.html').read_text('utf-8')) + (page / 'works.js').read_text('utf-8')
chars = ''.join(sorted(set(text) | set(map(chr, range(32, 127)))))
(page / 'fonts').mkdir(exist_ok=True)
for source, name in ((Path(sys.argv[1]), 'display'), (root / 'assets/fonts/Pretendard-Variable.woff2', 'text')):
    options = subset.Options(flavor='woff2', layout_features=['*'])
    font = subset.load_font(str(source), options)
    tool = subset.Subsetter(options)
    tool.populate(text=chars)
    tool.subset(font)
    out = page / 'fonts' / f'{name}.woff2'
    subset.save_font(font, str(out), options)
    print(name, out.stat().st_size // 1024, 'KB')
