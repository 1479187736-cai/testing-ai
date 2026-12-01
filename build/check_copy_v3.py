# -*- coding: utf-8 -*-
import json, re, io

p = r'D:\小红书测试题\16篇文案\skill_v3.json'
with io.open(p, encoding='utf-8') as f:
    data = json.load(f)

BANNED = ['至少', '其实', '真正', '只有你', '只不过', '反而', '你会发现', '允许自己', '学会接纳', '这说明你']
BANNED_RE = re.compile(r'把[^，。！？]{0,8}变成')

def n(s):
    return len(re.sub(r'\s', '', s))

print(f"{'key':4} {'scene':>5} {'shot':>4} {'conn':>4} {'adv':>3} {'exp':>3}  verbatim  banned  device/opening/ending")
for key, v in data['items'].items():
    scene = v['scene']; shot = v['screenshot']; conn = v['connection']; adv = v['advice']; exp = v['explanation']
    banned = [w for w in BANNED if w in (scene + conn + exp + adv)]
    if BANNED_RE.search(scene + conn + exp + adv):
        banned.append('把…变成…')
    flags = []
    if not (120 <= n(scene) <= 160): flags.append('scene!')
    if n(shot) > 25: flags.append('shot!')
    if not (30 <= n(conn) <= 50): flags.append('conn!')
    if n(adv) > 30: flags.append('adv!')
    if n(exp) > 45: flags.append('exp!')
    print(f"{key:4} {n(scene):5} {n(shot):4} {n(conn):4} {n(adv):3} {n(exp):3}  {str(scene.find(shot)>=0):8}  {str(banned):20} {v['meta']['device']}/{v['meta']['opening']}/{v['meta']['ending']} {' '.join(flags)}")

from collections import Counter
for field in ('device', 'opening', 'ending'):
    c = Counter(v['meta'][field] for v in data['items'].values())
    print(field, dict(c))
