# -*- coding: utf-8 -*-
import json, io

path = r'D:\小红书测试题\16篇文案\skill_v3.json'
with io.open(path, encoding='utf-8') as f:
    d = json.load(f)

it = d['items']

it['J-C']['connection'] = '别人把东西收进去就结束了；你连自己的桌子都要再挪一次，才肯坐。'
it['J-C']['scene'] = it['J-C']['scene'].replace(
    '桌上那杯水凉了，你端起来喝了一口，又放回原位。',
    '桌上那杯水凉了，你端起来喝了一口，又放回原位；杯壁上的水汽干了。'
)

it['M-T']['connection'] = '你发的是晚霞，等的是有人先说话；天黑了，群里一个字都没有。'

it['M-O']['scene'] = it['M-O']['scene'].replace(
    '继续看剧；剧里那句台词重复了一遍，你没听清。',
    '继续看剧；剧里那句台词重复了一遍，你没听清。茶几上还有半袋薯片，你没伸手。'
)

it['F-O']['scene'] = it['F-O']['scene'].replace(
    '你在等外卖，门铃响了一声。',
    '你在等外卖，是麻辣烫，汤在袋底晃，门铃响了一声。你把手机换到另一只手。'
)

it['M-C']['screenshot'] = '泡面往下压了压'
it['M-C']['scene'] = it['M-C']['scene'].replace(
    '结账时你挑了没人的自助通道，袋子装得很慢。',
    '结账时你挑了没人的自助通道，袋子装得很慢；后面的人也没催。'
)

it['G-P']['scene'] = it['G-P']['scene'].replace(
    '十一点半，你把文档存成“本周复盘_final”，又改了个名。',
    '十一点，你把文档存成“本周复盘_final”，又改了个名；再看时间，十一点半。'
)

it['G-C']['scene'] = it['G-C']['scene'].replace(
    '散场时你在酒店门口等车，又摸出那张纸巾看了一眼。',
    '散场时你在酒店门口等车，把纸巾塞进喜糖袋；司机问“走吗”，你说“走”。'
)

with io.open(path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('updated')
