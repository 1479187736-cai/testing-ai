# -*- coding: utf-8 -*-
import json, io

path = r'D:\小红书测试题\16篇文案\skill_v3.json'
with io.open(path, encoding='utf-8') as f:
    d = json.load(f)
it = d['items']

it['M-T']['connection'] = '发出去的是第一张，重新拍的那张留在了相册；群里还是没人说话。'
it['F-P']['explanation'] = '你先替别人检查了一遍，再让他们看；检查完，还是删了重发。'

with io.open(path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('ok')
