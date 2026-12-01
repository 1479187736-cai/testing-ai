# -*- coding: utf-8 -*-
import json, io

src = r'D:\小红书测试题\16篇文案\skill_v4.json'
dst = r'D:\小红书测试题\site\js\data.js'

with io.open(src, encoding='utf-8') as f:
    d = json.load(f)

with io.open(dst, encoding='utf-8') as f:
    text = f.read()

comment_start = text.index('/* 占位文案')
bands_idx = text.index('\nconst BANDS = [')
prefix = text[:comment_start]
suffix = text[bands_idx:]

lines = []
lines.append('/* v4 定稿：16 组按四门盲测后写入；类型对 1:1。')
lines.append(' * 后续改动仍走 review.html，只替换通过的组合。')
lines.append(' */')
lines.append('const RESULTS = {')
for key, item in d['items'].items():
    lines.append(f"  '{key}': {{")
    for field in ('scene', 'screenshot', 'connection', 'explanation', 'advice'):
        lines.append(f"    {field}: {json.dumps(item[field], ensure_ascii=False)},")
    lines.append('  },')
lines.append('};')
new_block = '\n'.join(lines) + '\n'

with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
    f.write(prefix + new_block + suffix)

print('wrote', dst)
