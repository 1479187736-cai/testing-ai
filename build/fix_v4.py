# -*- coding: utf-8 -*-
import json, io

p = r'D:\小红书测试题\16篇文案\skill_v4.json'
with io.open(p, encoding='utf-8') as f:
    d = json.load(f)
it = d['items']

it['J-T']['connection'] = '你在别人的合照里，把自己挪到不抢画面的位置，才最后按下发送。'
it['J-O']['connection'] = '朋友要的那张，你修好了，也划掉了；草稿箱里九张都在，一张没删。'
it['F-P']['connection'] = '朋友只看过第一版；你发出去的那条，是他从头到尾没见过的第二版。'

it['M-T']['scene'] = it['M-T']['scene'].replace('第三次干脆把手机反扣', '第三次把手机反扣')
it['G-C']['scene'] = it['G-C']['scene'].replace('桌上转到第三道菜时有人聊起房贷', '第三道菜时有人聊起房贷').replace('散场前你发了张婚礼照片', '散场前你发了张照片')
it['F-P']['scene'] = it['F-P']['scene'].replace('外卖到了，你没起身', '外卖到了，是麻辣烫，你没起身，也没去拿')

with io.open(p, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('fixed')
