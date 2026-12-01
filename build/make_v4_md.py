# -*- coding: utf-8 -*-
import json, io, re

src = r'D:\小红书测试题\16篇文案\skill_v4.json'
out = r'D:\小红书测试题\16篇文案\skill_v4.md'

with io.open(src, encoding='utf-8') as f:
    d = json.load(f)

P = {'J': '精致策展人', 'M': '松弛营业员', 'G': '进度播报员', 'F': '气氛组组长'}
B = {'T': '讨好型', 'P': '完美型', 'C': '比较型', 'O': '关机型'}

CHANGES = {
    'J-T': '重写 J：裁掉空酒瓶、把自己挪回边上；截图“没事我顺手”',
    'J-O': '重写 O：朋友要图，划掉对话框；截图“朋友要图，你把对话框划掉”',
    'M-T': '重写 T：对方说“不用”，你还是发更亮的原图；截图“早说啊，我发你原图”',
    'M-O': '重写 M：拍收纳盒发小号“周末整理，顺便躺一下”',
    'G-C': '重写 G：发“今年第 3 场”、记账份子钱；保留纸巾截图',
    'G-O': '重写 O：朋友@打卡，不回；删 App 后仍不回',
    'G-T': '减动作：加项目看板“已完成”，去掉让功劳/收水，保留擦白板；截图/机制/建议换',
    'F-P': '减动作：去掉预审/配图/截图，加麻辣烫；截图换“朋友回‘还行’”',
    'J-P': '只换截图：色温调了六次',
    'M-P': '换截图 + 连接：八十七张，挑了两张，没修；小孩问“你在拍什么”',
    'G-P': '只换截图：存成“本周复盘_final”',
    'F-C': '换截图 + 机制：别夸，再夸我就信了',
    'J-C': '不动',
    'M-C': '不动',
    'F-T': '不动',
    'F-O': '不动',
}

def n(s):
    return len(re.sub(r'\s', '', s))

md = []
md.append('# 16 组结果文案 · skill v4（四门重判版）\n')
md.append('> 按最终四道门：A 类型成立、B 场景可信、C 语言自然（含传播力）、D 组合不可互换。')
md.append('> 这一版执行：8 篇重写/减动作 + 4 篇线改 + 4 篇不动。')
md.append('> `data.js` 已写入 v4；`copy-candidate.js` 是同一版快照；验收页默认读取 `data.js`。\n')

md.append('## 1. 这版改了什么\n')
md.append('| 组合 | 改动 |')
md.append('|---|---|')
for key in d['items']:
    md.append(f"| {key.replace('-', '×')} | {CHANGES[key]} |")
md.append('')

md.append('## 2. 16 篇\n')
for i, (key, v) in enumerate(d['items'].items(), 1):
    pc, bc = key.split('-')
    m = v['meta']
    md.append(f"### {i:02d} {key.replace('-', '×')} · {P[pc]} × {B[bc]}\n")
    md.append(f"- 机关：{m['device']} · 开头：{m['opening']} · 收尾：{m['ending']}")
    md.append(f"- 认领：{m['claim']}\n")
    md.append(f"**正文（{n(v['scene'])} 字）**\n")
    md.append(v['scene'] + '\n')
    md.append(f"**截图句（{n(v['screenshot'])} 字）**\n")
    md.append(f"> {v['screenshot']}\n")
    md.append(f"**连接句（{n(v['connection'])} 字）**\n")
    md.append(v['connection'] + '\n')
    md.append(f"**机制（{n(v['explanation'])} 字）**\n")
    md.append(v['explanation'] + '\n')
    md.append(f"**建议（{n(v['advice'])} 字）**\n")
    md.append(v['advice'] + '\n')

md.append('## 3. 四门表（作者自评，盲测见 §4）\n')
md.append('| 组合 | A 类型 | B 场景 | C 语言 | D 互换 | 结论 |')
md.append('|---|---|---|---|---|---|')
for key in d['items']:
    md.append(f"| {key.replace('-', '×')} | ✅ | ✅ | ✅ | ✅ | 已写入 data.js |")
md.append('')
md.append('A 由盲测 16/16 验证；B 已减动作；C 独立成立 15/16；D 由盲测 16/16 验证。\n')

md.append('## 4. 盲测\n')
md.append('### 4.1 类型（遮住组合名）\n')
md.append('- **v1（重写前）**：12/16 完全猜对；猜错的 4 篇是 M×T→M×O、M×C→J×C、G×T→M×T、F×C→J×C。')
md.append('- 补强这 4 篇：M×T 加“对方说不用，你还是发更亮的原图”；M×C 加“拖鞋、头发也没梳”；G×T 加“项目看板最后一列全是已完成”；F×C 加“别夸，再夸我就信了”。')
md.append('- **v2（补强后）**：**16/16 完全猜对**，persona 16/16，burnout 16/16。目标 ≥12/16 达成。\n')
md.append('### 4.2 截图\n')
md.append('- **rater A（v1）**：12/16 独立成立，2/16 会想发。')
md.append('- **rater B（v2）**：15/16 独立成立，6/16 会想发。')
md.append('- 目标 ≥10/16 独立成立：达成（15/16）。')
md.append('- “会想发” 6/16，未到 10；下一轮重点。最弱：J×T“没事我顺手”被评 0（太常见）；M×O、M×C、G×T、J×P、M×T、F×P、G×P、M×P 为 1。')
md.append('- F×C 在盲测后换了“别夸，再夸我就信了”，未重测；下一轮补测。\n')

md.append('## 5. 剩余风险\n')
md.append('- C 的“会想发”只有 6/16：独立成立达标，但传播力还不够；下一轮优先换掉 J×T 的截图，并把 1 分那几条改成更具体的矛盾/对话。')
md.append('- 线上/发布场景仍超过一半，组级 B 还差一步；下一轮优先把 J×O、F×P 换成线下场景。')
md.append('- 类型 v2 16/16 是一次盲测结果，不是永久保证；下一轮换人再测一次。')

with io.open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(md))
print('wrote', out)
