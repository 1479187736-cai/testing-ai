# -*- coding: utf-8 -*-
import json, io

p = r'D:\小红书测试题\16篇文案\skill_v4.json'
with io.open(p, encoding='utf-8') as f:
    d = json.load(f)
it = d['items']

it['M-T']['scene'] = (
    '楼下有人喊收衣服，你应了一声。没修的晚霞，配文“随便拍拍”，发完群里没人说话。'
    '回来点开群聊，又关掉，第三次把手机反扣。有人私聊你“拍得挺好看”，你回“早说啊，我发你原图”，'
    '对方说“不用不用，我就随口一夸”，你还是翻了半天相册，发了张更亮的。天黑了。'
)

it['M-C']['scene'] = it['M-C']['scene'].replace(
    '周六下午，超市的广播在放十年前的歌；',
    '周六下午，你穿着拖鞋，头发也没梳，超市的广播在放十年前的歌；'
)

it['G-T']['scene'] = (
    '“那你是不是要升了？”评审会散场后，同事在茶水间问。你回“没有没有，运气好”。咖啡机响了一声。'
    '刚才的评审会，你讲了二十分钟，把项目看板投在屏幕上，最后一列全是“已完成”；PPT 最后一页写着团队名单。'
    '散会你留下来擦白板，把没喝完的矿泉水收走，才过来接水。回工位时领导说“今天讲得不错”，你笑了笑，没接话。'
)

it['F-C']['scene'] = it['F-C']['scene'].replace(
    '你笑着回了个表情包，退出来，',
    '你笑着回了个表情包，又补了句“别夸，再夸我就信了”，等别人接。退出来，'
)
it['F-C']['screenshot'] = '别夸，再夸我就信了'

with io.open(p, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('strengthened')
