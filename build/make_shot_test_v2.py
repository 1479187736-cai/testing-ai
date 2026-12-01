# -*- coding: utf-8 -*-
import json, io, random

src = r'D:\小红书测试题\16篇文案\skill_v4.json'
with io.open(src, encoding='utf-8') as f:
    d = json.load(f)

keys = list(d['items'].keys())
random.Random(29).shuffle(keys)

L = []
L.append('# Screenshot independence test v2\n')
L.append('你只读这个文件，不要打开同目录的其他文件。\n')
L.append('下面是 16 句从不同文案里截出来的话，没有上下文。请只判断这句话本身：')
L.append('0 = 需要上下文才懂，单独看没意思；1 = 还行，但不会转；2 = 有意思，会想发给朋友/想问“然后呢”。')
L.append('不要猜它属于哪篇，只评句子本身的独立传播力。\n')
for i, key in enumerate(keys, 1):
    L.append(f'### L{i:02d}\n{d["items"][key]["screenshot"]}\n')
L.append('\n## 输出\n')
L.append('只返回 JSON，不要解释：{"L01":2, "L02":1, ... "L16":0}')

with io.open(r'D:\小红书测试题\16篇文案\screenshot_test_v2.md', 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(L))

with io.open(r'D:\小红书测试题\16篇文案\screenshot_key_v2.json', 'w', encoding='utf-8', newline='\n') as f:
    json.dump({f'L{i:02d}': key for i, key in enumerate(keys, 1)}, f, ensure_ascii=False, indent=2)

print('wrote v2', keys)
