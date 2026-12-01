# -*- coding: utf-8 -*-
import json, io

path = r'D:\小红书测试题\16篇文案\skill_v3.json'
with io.open(path, encoding='utf-8') as f:
    d = json.load(f)
it = d['items']

it['G-T']['scene'] = (
    '“那你是不是要升了？”评审会散场后，同事在茶水间问。你回“没有没有，运气好”，又补“主要是大家帮忙”。'
    '茶水间的咖啡机响了一声，没人去接。刚才的评审会，你讲了二十分钟，PPT 最后一页写着团队名单；'
    '散会你留下来擦白板，把没喝完的矿泉水收走，才过来接水。回工位时领导说“今天讲得不错”，你说“都是大家配合”。'
)
it['G-O']['scene'] = (
    '第 100 天，你本来要打卡。晚上十点你打开那个 App，看到连续记录那行字，退出来，去洗了个澡；'
    '热水器响了一下，水温忽冷忽热。回来又打开，弹窗问“今天也要记录吗”，你点了“稍后”。'
    '第 101 天，你把那个 App 删了，桌面空出一格；你把旁边的图标往中间挪了挪，又挪回去。'
)
it['G-O']['meta']['ending'] = '动作'

with io.open(path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('ok')
