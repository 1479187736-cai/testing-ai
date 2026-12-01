# -*- coding: utf-8 -*-
import json, io

path = r'D:\小红书测试题\16篇文案\skill_v3.json'
with io.open(path, encoding='utf-8') as f:
    d = json.load(f)
it = d['items']

it['G-T']['scene'] = (
    '“那你是不是要升了？”散会后同事在茶水间问。你回“没有没有，运气好”，又补“主要是大家帮忙”。'
    '茶水间的咖啡机响了一声，没人去接。下午的评审会，你讲了二十分钟，PPT 最后一页写着团队名单；'
    '散会你留下来擦白板，把没喝完的矿泉水收走。回工位时领导说“今天讲得不错”，你说“都是大家配合”。'
)
it['G-T']['connection'] = '进度是你报的，功劳你一句句让出去；连散会后的白板，也是你擦的。'
it['G-T']['explanation'] = '你习惯把成绩说小一点，好像这样就不会有人觉得你在炫耀。'
it['G-T']['advice'] = '下次别人夸你，先说“谢谢”。'
it['G-T']['meta']['claim'] = 'G：评审会讲二十分钟、PPT 进度；T：让功劳、擦白板、收矿泉水'

with io.open(path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('ok')
