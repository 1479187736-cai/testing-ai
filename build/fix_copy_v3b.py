# -*- coding: utf-8 -*-
import json, io

path = r'D:\小红书测试题\16篇文案\skill_v3.json'
with io.open(path, encoding='utf-8') as f:
    d = json.load(f)
it = d['items']

it['M-T']['connection'] = '你发的是晚霞，等的是有人先说话；天黑了，群里还是一个字都没有。'
it['J-C']['meta']['ending'] = '物件'
it['M-C']['meta']['ending'] = '别人反应'
it['G-P']['meta']['ending'] = '时间'
it['G-C']['meta']['ending'] = '对话'

with io.open(path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('ok')
