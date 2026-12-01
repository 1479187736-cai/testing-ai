# -*- coding: utf-8 -*-
"""Extra checks for the v1.2 commercialisation/delivery section."""
import sys
from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

doc = Document(sys.argv[1])
full_parts = []
for child in doc.element.body.iterchildren():
    tag = child.tag.split("}")[-1]
    if tag == "p":
        full_parts.append(Paragraph(child, doc).text)
    elif tag == "tbl":
        t = Table(child, doc)
        for row in t.rows:
            seen, cells = set(), []
            for c in row.cells:
                if id(c._tc) in seen:
                    continue
                seen.add(id(c._tc))
                cells.append(c.text)
            full_parts.append(" | ".join(cells))
full = "\n".join(full_parts)

checks = {
    "版本 1.3": "版本：1.3" in full,
    "定价 1.99": "¥1.99" in full,
    "16 道卖点": "16 道生活情境题" in full,
    "第 9 节存在": "9. 商业化与履约" in full,
    "发货模板": "验证码：482913" in full,
    "口令 6 位": "6 位数字" in full,
    "不做核销": "不做一次性核销" in full,
    "localStorage": "localStorage" in full,
    "页面表含商品页": "商品页（小红书内）" in full,
    "落地页在表中": "落地页" in full,
    "埋点 6 事件": "share_copy" in full,
    "验收改编号": "10. 验收标准" in full and "9. 验收标准" not in full,
    "优先级编号": "11. 开发优先级与迭代建议" in full,
    "风险编号": "12. 风险与注意事项" in full,
    "旧付费非目标已删": "付费体系或长期内容运营" not in full,
    "旧无数据库口径已删": "MVP 不需要数据库" not in full,
    "分享卡无二维码": "不放二维码" in full,
    "娱乐声明仍在": "不是心理测评" in full,
    "无错别字小王书": "小王书" not in full,
}
bad = [k for k, v in checks.items() if not v]
for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
print("\nFAILED:", bad if bad else "none")
raise SystemExit(1 if bad else 0)
