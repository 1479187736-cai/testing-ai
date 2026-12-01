# -*- coding: utf-8 -*-
import io

p = r'D:\小红书测试题\site\js\review.js'
with io.open(p, encoding='utf-8') as f:
    s = f.read()

s = s.replace('RESULTS', 'Source')
s = s.replace(
    "const REVIEW_KEY = 'pf_copy_review_v1';",
    "const REVIEW_KEY = window.PF_CANDIDATE_RESULTS ? 'pf_copy_review_v3_candidate' : 'pf_copy_review_v1';\nconst Source = window.PF_CANDIDATE_RESULTS || RESULTS;"
)

s = s.replace(
    "        <span class=\"status ${st.cls}\">${st.label}</span>\n      </div>\n\n      <div class=\"scene\">",
    "        <span class=\"status ${st.cls}\">${st.label}</span>\n      </div>\n      ${v.meta ? `<div class=\"meta mono\">机关 ${v.meta.device} · 开头 ${v.meta.opening} · 收尾 ${v.meta.ending}</div>` : ''}\n\n      <div class=\"scene\">"
)

s = s.replace(
    "        auto: autoChecks(Source[key]),",
    "        meta: Source[key].meta || null,\n        auto: autoChecks(Source[key]),"
)

s = s.replace(
    "    source: 'site/js/data.js',",
    "    source: window.PF_CANDIDATE_RESULTS ? 'site/js/copy-candidate.js' : 'site/js/data.js',"
)

with io.open(p, 'w', encoding='utf-8', newline='\n') as f:
    f.write(s)
print('patched')
