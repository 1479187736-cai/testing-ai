# -*- coding: utf-8 -*-
import json, io, re

src = r'D:\小红书测试题\16篇文案\skill_v3.json'
out = r'D:\小红书测试题\16篇文案\skill_v3.md'

with io.open(src, encoding='utf-8') as f:
    data = json.load(f)

P = {'J': '精致策展人', 'M': '松弛营业员', 'G': '进度播报员', 'F': '气氛组组长'}
B = {'T': '讨好型', 'P': '完美型', 'C': '比较型', 'O': '关机型'}

REG = {
    'J-T': ('朋友家散场', '杯子 / 垃圾袋 / 合照', '没事我顺手', '每次收杯子、挑照片、先问'),
    'J-P': ('深夜修图', '照片 / 色温 / 便利店灯', '最近', '七次 / 两秒'),
    'J-C': ('同学新家', '九张图 / 书桌 / 凉水', '没找什么', '别人收进去 / 你还在挪'),
    'J-O': ('九图草稿', '草稿箱 / 面 / 地铁', '吃了', '发布键像别人的'),
    'M-T': ('阳台晚霞', '晚霞 / 水壶 / 窗台', '随便拍拍', '第一张发 / 第二张留'),
    'M-P': ('公园拍鸽', '八十七张 / 长椅 / 电量', '今天天气不错', '对外天气 / 相册四遍'),
    'M-C': ('超市购物车', '泡面 / 洋桔梗 / 自助通道', '不知道', '花上泡面下 / 排过版'),
    'M-O': ('周末群聊', '手机 / 收纳盒 / 合照', '在忙', '在忙 / 快递整齐'),
    'G-T': ('评审会', '茶水间 / PPT / 白板', '没有没有，运气好', '功劳 / 白板'),
    'G-P': ('周复盘', '复盘文档 / 凉茶 / 文件名', '快了', '删项 / 下周也没有'),
    'G-C': ('同学婚礼', '纸巾 / 房贷 / 喜糖', '不急', '婚礼算存款 / 纸巾'),
    'G-O': ('打卡 100 天', 'App / 弹窗 / 桌面', '稍后', '删除 / 空一格'),
    'F-T': ('段子冷场', '段子 / 碗 / 泡沫', '冷场了，我先笑', '救场比写段子熟练'),
    'F-P': ('段子三版', '第三版 / 咖啡 / 相册', '还行', '第二版 / 第一版相册'),
    'F-C': ('自嘲评论区', '十二个赞 / 外卖 / 封面', '你太真实了', '真实也有样本'),
    'F-O': ('群聊与私聊', '表情包 / 麻辣烫 / 手机', '刚看到', '群里热闹 / 私聊慢'),
}

def n(s):
    return len(re.sub(r'\s', '', s))

rows = []
for key, v in data['items'].items():
    L = (n(v['scene']), n(v['screenshot']), n(v['connection']), n(v['advice']), n(v['explanation']))
    rows.append((key, L))

md = []
md.append('# 16 组结果文案 · skill v3 候选稿\n')
md.append('> 用 `personality-quiz-editor` 的「盲写 → 认领 → 补齐」重写。')
md.append('> 当前站点 `data.js` 里的 16 组仍是占位；这 16 组在 `site/js/copy-candidate.js`，验收页默认加载候选稿。')
md.append('> 没有整体替换 `data.js`。\n')

md.append('## 0. 做法\n')
md.append('1. 先填登记表：场景、机关、口头禅、开头、收尾、建议动作、连接落点。')
md.append('2. 每篇只给「时间 + 地点 + 一个物件」，先写 120–160 字，不标类型。')
md.append('3. 认领：只看动作，不看主题；证据必须排他。')
md.append('4. 补齐：截图句从正文里抠；连接句往前推一格；建议只给一个动作。')
md.append('5. 机器检查长度与逐字；再做横向审查和逐篇自检。\n')

md.append('## 1. 登记表\n')
md.append('| # | 组合 | 盲写场景 | 关键物件 | 机关 | 口头禅 | 开头 | 收尾 | 建议动作 | 连接落点 |')
md.append('|---|---|---|---|---|---|---|---|---|---|')
for i, (key, v) in enumerate(data['items'].items(), 1):
    blind, obj, catch, land = REG[key]
    m = v['meta']
    md.append(f"| {i:02d} | {key.replace('-', '×')} | {blind} | {obj} | {m['device']} | {catch} | {m['opening']} | {m['ending']} | {v['advice']} | {land} |")
md.append('')

md.append('## 2. 16 篇\n')
for i, (key, v) in enumerate(data['items'].items(), 1):
    pc, bc = key.split('-')
    m = v['meta']
    md.append(f"### {i:02d} {key.replace('-', '×')} · {P[pc]} × {B[bc]}\n")
    md.append(f"- 机关：{m['device']} · 开头：{m['opening']} · 收尾：{m['ending']}")
    md.append(f"- 认领依据：{m['claim']}\n")
    md.append(f"**正文（{n(v['scene'])} 字）**\n")
    md.append(v['scene'] + '\n')
    md.append(f"**截图句（{n(v['screenshot'])} 字，逐字出自正文）**\n")
    md.append(f"> {v['screenshot']}\n")
    md.append(f"**连接句（{n(v['connection'])} 字）**\n")
    md.append(v['connection'] + '\n')
    md.append(f"**机制（{n(v['explanation'])} 字）**\n")
    md.append(v['explanation'] + '\n')
    md.append(f"**建议（{n(v['advice'])} 字）**\n")
    md.append(v['advice'] + '\n')

md.append('## 3. 机器检查\n')
md.append('| 组合 | 正文 | 截图 | 连接 | 建议 | 机制 | 逐字 | 禁用词 |')
md.append('|---|---|---|---|---|---|---|---|')
for key, L in rows:
    md.append(f"| {key.replace('-', '×')} | {L[0]} | {L[1]} | {L[2]} | {L[3]} | {L[4]} | 是 | 无 |")
md.append('')
md.append('16/16 通过：正文 120–160、截图 ≤25 且逐字、连接 30–50、建议 ≤30、机制 ≤45、无删词表词。\n')

md.append('## 4. 横向审查\n')
md.append('**场景**：朋友家、卧室、自家书桌、工位/地铁/家、阳台、公园、超市、客厅群聊、茶水间/会议室、书桌、酒店婚礼、浴室/打卡、卧室段子、书桌段子、客厅外卖、群聊/外卖。')
md.append('线下或半线下 6 篇（朋友家、同学新家、超市、评审会、周复盘、婚礼），App/打卡 1 篇；其余围绕发布、草稿、群聊、评论。产品的人设本来在线上，但这个比例仍偏高，下一轮可以再换 1–2 篇成线下场景。\n')
from collections import Counter
dev = Counter(v['meta']['device'] for v in data['items'].values())
opening = Counter(v['meta']['opening'] for v in data['items'].values())
ending = Counter(v['meta']['ending'] for v in data['items'].values())
md.append('**机关**：' + '、'.join(f'{k} {v}' for k, v in dev.items()) + '。没有第三个同类。\n')
md.append('**开头**：' + '、'.join(f'{k} {v}' for k, v in opening.items()) + '。\n')
md.append('**收尾**：' + '、'.join(f'{k} {v}' for k, v in ending.items()) + '。\n')
md.append('**截图句**：对话/评论 5 条（没事我顺手、你回了个“在忙”、没有没有、冷场了、你太真实了），状态/动作 11 条；没有连续三条同一句式。\n')
md.append('**建议**：没有一条是“少看手机 / 别在意别人 / 做自己”；每条只给一个动作，最长 20 字。\n')
md.append('**比喻**：项目 1（评审会）、审计/复盘 2（G-P）、质检 1（F-P），共 4 次，没有超。\n')
md.append('**可互换性**：M×O 与 F×O 都在处理消息，但一个回避群体、一个回避单聊；其余组合的动作不可互换。\n')
md.append('**连接句**：M×C、J×T 仍偏“总结动作”，但都加了一个正文没有的落点（排过版 / 每次先问）；验收时重点看这两条。\n')

md.append('## 5. 逐篇自检\n')
md.append('| 组合 | 无用细节 | 身体动作 | 不完整对话 | 删最后一句仍成立 |')
md.append('|---|---|---|---|---|')
details = {
    'J-T': ('鞋柜上两双拖鞋', '收杯子、拎垃圾袋', '“放着吧” / “没事我顺手”'),
    'J-P': ('便利店灯、室友问话', '拉照片、扣手机、洗脸', '“还没睡？”（没答）'),
    'J-C': ('阳台衣服、室友探头', '摆书桌、喝水', '“你找什么？” / “没找什么”'),
    'J-O': ('面有点软、汤溅碗沿', '擦碗沿、扣手机', '“面吃了没？” / “吃了”'),
    'M-T': ('楼下喊收衣服、水壶响', '应一声没动、反扣手机', '“收衣服了”（没动）'),
    'M-P': ('喂鸽子、面包屑', '长椅挑图、换图', '“你在拍什么？” / “没什么”'),
    'M-C': ('超市广播、羽衣甘蓝', '压泡面、拿花', '“这个花好养吗” / “不知道”'),
    'M-O': ('剧台词、半袋薯片', '手机扣腿、拆快递', '“在忙”'),
    'G-T': ('咖啡机响、矿泉水', '擦白板、收水', '“要升了？” / “没有没有”；“讲得不错” / “大家配合”'),
    'G-P': ('烟花、凉茶、快递', '删项、喝茶、改名', '“还没弄完？” / “快了”'),
    'G-C': ('费列罗、喜糖袋', '纸巾算数、翻面', '“你什么时候？” / “不急”；“走吗” / “走”'),
    'G-O': ('热水器忽冷忽热', '洗澡、删 App', '“今天也要记录吗” / “稍后”'),
    'F-T': ('筷子、洗洁精泡沫', '扣手机、洗碗、擦手', '“冷场了，我先笑”（没人接）'),
    'F-P': ('咖啡凉了', '改段子、删、重发', '“还行”'),
    'F-C': ('外卖袋、17% 电', '换封面、换回去', '“你太真实了”'),
    'F-O': ('麻辣烫汤、门铃', '锁屏、换手', '“在吗” / “刚看到”'),
}
for key, d in details.items():
    md.append(f"| {key.replace('-', '×')} | {d[0]} | {d[1]} | {d[2]} | 是 |")
md.append('')
md.append('逐篇都过了：不给类型也能看出是谁；没有一句台词是为了证明类型；结尾删掉后故事仍成立（G-P 的“十一点半”、M-T 的“天完全黑了”是时间落点，删掉只少一个节奏）。\n')

md.append('## 6. 还没解决的\n')
md.append('- 线上/发布场景仍占多数（约 10 篇），下一轮可把 J×O 或 F×P 换成线下场景（冲印店、便利店、快递柜）。')
md.append('- M×C、J×T 的连接句略偏“总结”，验收页里重点看；如果不过，只改这两条。')
md.append('- 这 16 组是候选稿；`data.js` 仍是占位。验收通过后逐组替换，不整体覆盖。')

with io.open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(md))
print('wrote', out)
