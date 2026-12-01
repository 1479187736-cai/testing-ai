# -*- coding: utf-8 -*-
import json, re, io

path = r'D:\小红书测试题\16篇文案\skill_v3.json'
with io.open(path, encoding='utf-8') as f:
    d = json.load(f)

BANNED = ['至少', '其实', '真正', '只有你', '只不过', '反而', '你会发现', '允许自己', '学会接纳', '这说明你']
BANNED_RE = re.compile(r'把[^，。！？]{0,8}变成')
def n(s): return len(re.sub(r'\s', '', s))

fails = []
rows = []
for key, v in d['items'].items():
    L = (n(v['scene']), n(v['screenshot']), n(v['connection']), n(v['advice']), n(v['explanation']))
    flags = []
    if not (120 <= L[0] <= 160): flags.append('scene')
    if L[1] > 25: flags.append('shotlen')
    if not (30 <= L[2] <= 50): flags.append('conn')
    if L[3] > 30: flags.append('advice')
    if L[4] > 45: flags.append('expl')
    if v['screenshot'] not in v['scene']: flags.append('verbatim')
    text = v['scene'] + v['connection'] + v['explanation'] + v['advice']
    if any(w in text for w in BANNED) or BANNED_RE.search(text): flags.append('banned')
    rows.append((key, L, flags))
    if flags: fails.append((key, flags))

for key, L, flags in rows:
    print(f"{key:4} scene={L[0]:3} shot={L[1]:2} conn={L[2]:2} adv={L[3]:2} exp={L[4]:2} {'OK' if not flags else ','.join(flags)}")

print('\nitems:', len(rows), 'failures:', len(fails))
if fails:
    print(fails)
