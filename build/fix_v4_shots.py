# -*- coding: utf-8 -*-
import json, io

p = r'D:\小红书测试题\16篇文案\skill_v4.json'
with io.open(p, encoding='utf-8') as f:
    d = json.load(f)
it = d['items']

it['J-T']['screenshot'] = '没事我顺手'
it['J-P']['screenshot'] = '色温调了六次'
it['F-P']['screenshot'] = '朋友回“还行”'

it['M-P']['scene'] = (
    '八十七张，挑了两张，没修，发出去。下午三点，你坐在公园长椅上，旁边有人在喂鸽子，面包屑落在你鞋边。'
    '配文是“今天天气不错”。发完你又在相册里把这两张来回对比了四遍，最后把第二张换成了第一张。'
    '小孩问“你在拍什么？”，你说“没什么”。手机剩百分之九的电，你才起身。'
)
it['M-P']['screenshot'] = '八十七张，挑了两张，没修'

it['J-O']['scene'] = (
    '下班前，你把周末拍的九张图修好，排序、裁切、调色，存进草稿箱。地铁上朋友要图，你把对话框划掉，没回。'
    '到家十点，你煮了碗面，面有点软，汤溅到碗沿，你拿纸擦了。室友问“面吃了没？”，你回“吃了”。'
    '吃完把手机扣在沙发上。草稿还在，你没发。'
)
it['J-O']['screenshot'] = '朋友要图，你把对话框划掉'

with io.open(p, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('updated')
