# -*- coding: utf-8 -*-
import json, io

src = r'D:\小红书测试题\16篇文案\skill_v3.json'
out = r'D:\小红书测试题\site\js\copy-candidate.js'

with io.open(src, encoding='utf-8') as f:
    data = json.load(f)

items = data['items']
body = json.dumps(items, ensure_ascii=False, indent=2)

with io.open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write('/* skill v3 候选稿：16 组按 personality-quiz-editor 重写。\n')
    f.write(' * 只有 review.html 加载；站点 data.js 仍是占位，验收通过后逐组替换。\n')
    f.write(' * 不要整体复制进 data.js。\n')
    f.write(' */\n')
    f.write('window.PF_CANDIDATE_RESULTS = ')
    f.write(body)
    f.write(';\n')

print('wrote', out)
