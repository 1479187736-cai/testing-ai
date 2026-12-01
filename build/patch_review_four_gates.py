# -*- coding: utf-8 -*-
import io, re

p = r'D:\小红书测试题\site\js\review.js'
with io.open(p, encoding='utf-8') as f:
    s = f.read()

s = s.replace(
    "  it.claim.q2 = Number(it.claim.q2) || 0;\n  it.claim.q3 = Number(it.claim.q3) || 0;",
    "  it.claim.typeOk = !!it.claim.typeOk;\n"
    "  it.claim.sceneOk = !!it.claim.sceneOk;\n"
    "  it.claim.languageOk = !!it.claim.languageOk;\n"
    "  it.claim.swapOk = !!it.claim.swapOk;"
)

s = s.replace(
    "  return c.personaEnough && c.burnoutEnough && c.q2 >= 1 && c.q3 >= 1;",
    "  return c.personaEnough && c.burnoutEnough && c.typeOk && c.sceneOk && c.languageOk && c.swapOk;"
)

s = s.replace(
    '<div class="claim-title mono"><span>三问认领</span><span>Q1 两维各 2 条动作</span></div>',
    '<div class="claim-title mono"><span>四门验收</span><span>A 证据 + B/C/D</span></div>'
)

ticks = '''        <label class="tick"><input type="checkbox" data-claim="typeOk" ${c.typeOk ? 'checked' : ''}> A 类型成立：其他类型不能合理解释</label>
        <label class="tick"><input type="checkbox" data-claim="sceneOk" ${c.sceneOk ? 'checked' : ''}> B 场景可信：没有连续三个证明动作，没有硬拼</label>
        <label class="tick"><input type="checkbox" data-claim="languageOk" ${c.languageOk ? 'checked' : ''}> C 语言自然：连接不总结、机制不诊断、有记得住的瞬间</label>
        <label class="tick"><input type="checkbox" data-claim="swapOk" ${c.swapOk ? 'checked' : ''}> D 组合不可互换：遮住类型能认出，换组不通</label>
'''
s = re.sub(r'\s*<div class="claim-scores">.*?</div>\n', '\n' + ticks, s, count=1, flags=re.S)

s = s.replace(
    "      alert('先给两个维度各 2 条动作证据，Q2/Q3 至少 1 分。');",
    "      alert('A 两个维度的证据 + B/C/D 四门全过才能通过。');"
)

s = s.replace(
    "btn.title = claimOk(it) ? '' : 'Q1 两维各 2 条动作 + Q2/Q3 ≥1 才能通过';",
    "btn.title = claimOk(it) ? '' : 'A 两维证据 + B/C/D 四门全过才能通过';"
)

s = s.replace(
    '${ok ? \'\' : \'title="Q1 两维各 2 条动作 + Q2/Q3 ≥1 才能通过"\'}',
    '${ok ? \'\' : \'title="A 两维证据 + B/C/D 四门全过才能通过"\'}'
)

s = s.replace(
    "        claim: {\n          ...it.claim,\n          q1: it.claim.personaEnough && it.claim.burnoutEnough ? 2 : 0,\n        },",
    "        gates: {\n          type: !!(it.claim.typeOk && it.claim.personaEnough && it.claim.burnoutEnough),\n          scene: !!it.claim.sceneOk,\n          language: !!it.claim.languageOk,\n          swap: !!it.claim.swapOk,\n        },\n        claim: { ...it.claim },"
)

with io.open(p, 'w', encoding='utf-8', newline='\n') as f:
    f.write(s)
print('patched review.js')
