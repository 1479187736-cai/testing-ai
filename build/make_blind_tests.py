# -*- coding: utf-8 -*-
import json, io, random

src = r'D:\小红书测试题\16篇文案\skill_v4.json'
with io.open(src, encoding='utf-8') as f:
    d = json.load(f)

keys = list(d['items'].keys())
random.Random(11).shuffle(keys)

lines = []
lines.append('# Blind reader test\n')
lines.append('你只读这个文件，不要打开同目录的其他文件。\n')
lines.append('下面有 16 段生活片段，以及 8 个类型的行为定义。每段请只凭**动作**判断：')
lines.append('1) 线上人设是 J/M/G/F 里的哪一个；2) 私下内耗是 T/P/C/O 里的哪一个。')
lines.append('不要因为“这段像某组合”就硬猜；按定义选最接近的。每段必须给一个答案；不确定也选，confidence 1–3。\n')
lines.append('## 类型定义\n')
lines.append('- **J 精致策展**：对呈现做筛选、编排、控制。裁切、挑图、排序、调色、为封面换版本。')
lines.append('- **M 松弛营业**：把投入藏起来，呈现“没费力”。不修就发、配文“随便拍拍”、把准备说成顺路。')
lines.append('- **G 进度播报**：记录、打卡、里程碑、复盘。把生活做成可查看的进度。')
lines.append('- **F 气氛组**：为别人生产/维持情绪。改段子、补梗、接梗、救冷场。')
lines.append('- **T 讨好**：把别人的感受/评价排在自己前面。先答应、救场、让功劳、别人一要就给。')
lines.append('- **P 完美**：完成后仍返工、检查、对齐标准。反复改、预审、删了重发。')
lines.append('- **C 比较**：用别人的进度/拥有/表现衡量自己。看别人后改自己、算账、对比。')
lines.append('- **O 关机**：面对需要回应/投入/处理的事，退出、搁置、断联。不回消息、锁屏、点“稍后”、缺席。')
lines.append('\n## 16 段\n')
for i, key in enumerate(keys, 1):
    lines.append(f'### S{i:02d}\n')
    lines.append(d['items'][key]['scene'] + '\n')

lines.append('\n## 输出\n')
lines.append('只返回一个 JSON 对象，不要解释，不要 markdown 代码块：')
lines.append('{"S01":{"persona":"J","burnout":"T","confidence":2}, ... "S16":{...}}')
lines.append('persona 只能是 J/M/G/F；burnout 只能是 T/P/C/O；confidence 是 1/2/3。')

with io.open(r'D:\小红书测试题\16篇文案\blind_test_a.md', 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(lines))

with io.open(r'D:\小红书测试题\16篇文案\blind_test_key.json', 'w', encoding='utf-8', newline='\n') as f:
    json.dump({f'S{i:02d}': key for i, key in enumerate(keys, 1)}, f, ensure_ascii=False, indent=2)

# screenshot test
shot_keys = list(d['items'].keys())
random.Random(23).shuffle(shot_keys)
sl = []
sl.append('# Screenshot independence test\n')
sl.append('你只读这个文件，不要打开同目录的其他文件。\n')
sl.append('下面是 16 句从不同文案里截出来的话，没有上下文。请只判断这句话本身：')
sl.append('0 = 需要上下文才懂，单独看没意思；1 = 还行，但不会转；2 = 有意思，会想发给朋友/想问“然后呢”。')
sl.append('不要猜它属于哪篇，只评句子本身的独立传播力。\n')
for i, key in enumerate(shot_keys, 1):
    sl.append(f'### L{i:02d}\n{d["items"][key]["screenshot"]}\n')
sl.append('\n## 输出\n')
sl.append('只返回 JSON，不要解释：{"L01":2, "L02":1, ... "L16":0}')
with io.open(r'D:\小红书测试题\16篇文案\screenshot_test.md', 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(sl))
with io.open(r'D:\小红书测试题\16篇文案\screenshot_key.json', 'w', encoding='utf-8', newline='\n') as f:
    json.dump({f'L{i:02d}': key for i, key in enumerate(shot_keys, 1)}, f, ensure_ascii=False, indent=2)

print('wrote blind tests')
print('scene order:', keys)
print('shot order:', shot_keys)
