# -*- coding: utf-8 -*-
"""Verify the built PRD: re-derive every score table from the printed option
labels and compare with the tables actually in the document."""
import re
import sys
from docx import Document

PATH = sys.argv[1]
doc = Document(PATH)
body = doc.element.body

from docx.table import Table
from docx.text.paragraph import Paragraph

seq = []  # ordered blocks: ("p", Paragraph) or ("t", Table)
for child in body.iterchildren():
    tag = child.tag.split("}")[-1]
    if tag == "p":
        seq.append(("p", Paragraph(child, doc)))
    elif tag == "tbl":
        seq.append(("t", Table(child, doc)))

TYPES = "JMGFTCPO"
opt_re = re.compile(r"^([A-D])\.\s*(.+?)\s*〔([JMGFTCPO])\s*·\s*([012])〕\s*$")
q_re = re.compile(r"^(Q\d+)\.\s")

# 1. parse question bank straight from the document text
bank = {}
cur = None
for kind, obj in seq:
    if kind != "p":
        continue
    text = obj.text.strip()
    m = q_re.match(text)
    if m and obj.style.name.startswith("Heading"):
        cur = m.group(1)
        bank[cur] = []
        continue
    m = opt_re.match(text)
    if m and cur:
        bank[cur].append((m.group(1), m.group(3), int(m.group(4)), m.group(2)))
    elif text and not m and cur and not obj.style.name.startswith("Heading"):
        if text.startswith(("A.", "B.", "C.", "D.")):
            raise SystemExit(f"option without score label: {text}")

print("questions parsed:", len(bank), sorted(bank, key=lambda q: int(q[1:])))
assert len(bank) == 16, "expected 16 questions"

problems = []
for qid, opts in bank.items():
    letters = [o[0] for o in opts]
    if letters != list("ABCD"):
        problems.append(f"{qid}: letters {letters}")
    types = [o[1] for o in opts]
    group = "J M G F".split() if int(qid[1:]) <= 8 else "T P C O".split()
    if sorted(types) != sorted(group):
        problems.append(f"{qid}: types {types}")

# 2. distribution per group, computed from the printed labels
def dist(qids, types):
    out = {t: {0: 0, 1: 0, 2: 0, "sum": 0, "last": 0} for t in types}
    for qid in qids:
        for letter, t, score, _ in bank[qid]:
            out[t][score] += 1
            out[t]["sum"] += score
            out[t]["last"] = int(qid[1:])
    return out

pdist = dist([f"Q{i}" for i in range(1, 9)], "J M G F".split())
bdist = dist([f"Q{i}" for i in range(9, 17)], "T P C O".split())

print("\npersona distribution (from printed labels):")
for t, d in pdist.items():
    print(f"  {t}: 0x{d[0]} 1x{d[1]} 2x{d[2]} sum={d['sum']} E={round(d['sum'] / 16 * 100)}")
    for k in (0, 1, 2):
        if d[k] == 0:
            problems.append(f"persona {t} has no {k}-intensity option")
if len({d["sum"] for d in pdist.values()}) != 1:
    problems.append("persona sums differ: " + str({t: d["sum"] for t, d in pdist.items()}))

print("\nburnout distribution (from printed labels):")
for t, d in bdist.items():
    print(f"  {t}: 0x{d[0]} 1x{d[1]} 2x{d[2]} sum={d['sum']} D={round(d['sum'] / 16 * 100)}")
    for k in (0, 1, 2):
        if d[k] == 0:
            problems.append(f"burnout {t} has no {k}-intensity option")

# 3. compare with tables that appear in the document
def cell_grid(t):
    grid = []
    for row in t.rows:
        cells, seen = [], set()
        for c in row.cells:
            if id(c._tc) in seen:
                continue
            seen.add(id(c._tc))
            cells.append(c.text.strip())
        grid.append(cells)
    return grid

score_tables = []
for kind, obj in seq:
    if kind != "t":
        continue
    g = cell_grid(obj)
    head = g[0]
    if head[:2] == ["题目", "A"]:
        score_tables.append(g)

print(f"\nscore matrix tables found: {len(score_tables)}")
mats = {}
for g in score_tables:
    for row in g[1:]:
        qid = row[0]
        mats[qid] = {L: int(v) for L, v in zip("ABCD", row[1:5])}
for qid, opts in bank.items():
    derived = {o[0]: o[2] for o in opts}
    if mats.get(qid) != derived:
        problems.append(f"matrix mismatch {qid}: table={mats.get(qid)} labels={derived}")

# 4. distribution tables in the document must equal the computed ones
for kind, obj in seq:
    if kind != "t":
        continue
    g = cell_grid(obj)
    head = g[0]
    if head[0] in ("人设", "类型") and "六题合计" in head:
        types = "J M G F".split() if head[0] == "人设" else "T P C O".split()
        src = pdist if head[0] == "人设" else bdist
        for row in g[1:]:
            t = row[0]
            d = src[t]
            want = [str(d[0]), str(d[1]), str(d[2]), str(d["sum"]), str(round(d["sum"] / 16 * 100))]
            if row[1:6] != want:
                problems.append(f"distribution row {t}: doc={row[1:6]} calc={want}")
        print("distribution table matched:", types)

# 5. rule checks
full = "\n".join(o.text for k, o in seq if k == "p")
for kind, obj in seq:
    if kind == "t":
        for row in cell_grid(obj):
            full += "\n" + " | ".join(row)

def near(label, needle, window=140):
    i = full.find(label)
    return (label in full) and (needle in full[max(0, i - window): i + window * 3])

checks = [
    ("方向阈值 20", "E − D ≥ 20" in full and "|E − D| < 20" in full),
    ("旧 6 分阈值已移除", "≥ 6" not in full and "< 6" not in full.replace("< 20", "")),
    ("双标签规则", "并列双标签" in full),
    ("Q12-D 新文案", any("关掉窗口，该干嘛干嘛" in o.text for k, o in seq if k == "p")),
    ("Q16-D 新文案", any("划走，关掉 App" in o.text for k, o in seq if k == "p")),
    ("Q10-A 新文案", any("脑子里过一遍有没有漏页" in o.text for k, o in seq if k == "p")),
    ("无主动休息误判", "主动给自己留出" not in full),
    ("16 题标注", "16 题" in full and full.count("12 题") <= 1),
    ("Q14-B 新文案", any("先问清楚要做什么" in o.text for k, o in seq if k == "p")),
    ("无重复矩阵附录", "最终强度矩阵汇总" not in full),
    ("E=50 承诺", "E = 50" in full),
    ("每题恒为 0/1/1/2", all(sorted(o[2] for o in bank[q]) == [0, 1, 1, 2] for q in bank)),
]
for name, ok in checks:
    print(("PASS " if ok else "FAIL ") + name)
    if not ok:
        problems.append(name)

if problems:
    print("\nPROBLEMS:")
    for p in problems:
        print(" -", p)
    raise SystemExit(1)
print("\nALL CHECKS PASSED")
