# -*- coding: utf-8 -*-
"""Build PRD v1.1 (节选题库与评分修订) from quiz_data.py.

Usage:
    python build_prd.py <template.docx> <out.docx>
Every number printed in the document (matrices, distributions) is computed
from quiz_data.py at build time, so questions and score tables cannot drift.
"""
import sys
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

import quiz_data as Q

DARK = RGBColor(0x17, 0x3C, 0x35)
RED = RGBColor(0x8B, 0x3F, 0x35)
GREY = RGBColor(0x52, 0x61, 0x5A)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
LABEL_GREY = RGBColor(0x6B, 0x7A, 0x72)


def clear_body(doc):
    body = doc.element.body
    for child in list(body.iterchildren()):
        if child.tag == qn("w:sectPr"):
            continue
        body.remove(child)


def para(doc, text="", size=None, bold=None, color=None, align=None, space_after=None,
         style=None, font=None):
    p = doc.add_paragraph(style=style)
    if align is not None:
        p.alignment = align
    if space_after is not None:
        p.paragraph_format.space_after = space_after
    if text:
        r = p.add_run(text)
        if size:
            r.font.size = Pt(size)
        if bold is not None:
            r.font.bold = bold
        if color is not None:
            r.font.color.rgb = color
        if font:
            r.font.name = font
            r._element.rPr.rFonts.set(qn("w:eastAsia"), font)
    return p


def h1(doc, text):
    return doc.add_paragraph(text, style="Heading 1")


def h2(doc, text):
    return doc.add_paragraph(text, style="Heading 2")


def h3(doc, text):
    p = doc.add_paragraph(style="Heading 3")
    r = p.add_run(text)
    r.font.size = Pt(10.5)
    r.font.bold = True
    r.font.color.rgb = DARK
    r.font.name = "Microsoft YaHei"
    r._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(3)
    return p


def bullets(doc, items, style="List Bullet"):
    for it in items:
        doc.add_paragraph(it, style=style)


def numlist(doc, items):
    for it in items:
        doc.add_paragraph(it, style="List Number")


def shade(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = tcPr.find(qn("w:shd"))
    if shd is None:
        shd = tcPr.makeelement(qn("w:shd"), {})
        tcPr.append(shd)
    shd.set(qn("w:fill"), fill)


def spacer(doc, size=4):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.line_spacing = 1.0
    if p.runs:
        p.runs[0].font.size = Pt(size)
    else:
        r = p.add_run("")
        r.font.size = Pt(size)
    return p


def table(doc, header, rows, widths, first_col_left=False):
    t = doc.add_table(rows=1, cols=len(header))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    hdr = t.rows[0]
    for i, text in enumerate(header):
        cell = hdr.cells[i]
        cell.width = Inches(widths[i])
        shade(cell, "173C35")
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.space_before = Pt(2)
        r = p.add_run(str(text))
        r.font.bold = True
        r.font.size = Pt(9)
        r.font.color.rgb = WHITE
        r.font.name = "Microsoft YaHei"
        r._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    # header repeats on the next page
    trPr = t.rows[0]._tr.get_or_add_trPr()
    trPr.append(trPr.makeelement(qn("w:tblHeader"), {}))

    for row in rows:
        cells = t.add_row().cells
        for i, text in enumerate(row):
            cell = cells[i]
            cell.width = Inches(widths[i])
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if (i == 0 and first_col_left) else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.space_before = Pt(2)
            r = p.add_run(str(text))
            r.font.size = Pt(9)
            r.font.name = "Microsoft YaHei"
            r._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    # keep short tables on one page: keep-with-next on every row but the last
    for ri, row in enumerate(t.rows):
        row._tr.get_or_add_trPr().append(row._tr.get_or_add_trPr().makeelement(qn("w:cantSplit"), {}))
        if ri == len(t.rows) - 1:
            continue
        for cell in row.cells:
            for par in cell.paragraphs:
                par.paragraph_format.keep_with_next = True
    spacer(doc)
    return t


def option_line(doc, letter, text, code, intensity):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(f"{letter}. {text}")
    r.font.name = "Microsoft YaHei"
    r._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    tag = p.add_run(f" 〔{code} · {intensity}〕")
    tag.font.size = Pt(8.5)
    tag.font.name = "Microsoft YaHei"
    tag._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    tag.font.color.rgb = LABEL_GREY
    return p


def question(doc, q):
    h3(doc, f"{q['id']}. {q['title']}")
    for letter, code, intensity, text in q["options"]:
        option_line(doc, letter, text, code, intensity)


def code_block(doc, lines, mono=True):
    """One paragraph with hard line breaks: the block never splits across pages."""
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.left_indent = Inches(0.16)
    p.paragraph_format.line_spacing = 1.15 if mono else 1.3
    p.paragraph_format.keep_together = True
    family = "Consolas" if mono else "Microsoft YaHei"
    for i, line in enumerate(lines):
        if i:
            p.add_run().add_break()
        r = p.add_run(line)
        r.font.size = Pt(8.5 if mono else 9)
        r.font.name = family
        r._element.rPr.rFonts.set(qn("w:eastAsia"), family)


PERSONA_DIST = Q.distribution(Q.PERSONA_QUESTIONS, Q.PERSONAS)
BURNOUT_DIST = Q.distribution(Q.BURNOUT_QUESTIONS, Q.BURNOUTS)
PERSONA_MATRIX = Q.matrix(Q.PERSONA_QUESTIONS)
BURNOUT_MATRIX = Q.matrix(Q.BURNOUT_QUESTIONS)
LETTERS = ("A", "B", "C", "D")


def build(path_in, path_out):
    doc = Document(path_in)
    clear_body(doc)

    # ---------------- 封面 ----------------
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(65)
    r = p.add_run("你的线上人设，")
    r.font.size = Pt(27)
    r.font.bold = True
    r.font.color.rgb = DARK
    r.font.name = "Microsoft YaHei"
    r._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    r.add_break()
    r2 = p.add_run("是靠哪种内耗撑起来的")
    r2.font.size = Pt(27)
    r2.font.bold = True
    r2.font.color.rgb = DARK
    r2.font.name = "Microsoft YaHei"

    para(doc, "产品需求文档（PRD）", size=16, color=RED, align=WD_ALIGN_PARAGRAPH.CENTER,
         space_after=Pt(20))

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for i, line in enumerate([
        "版本：1.3（16 题题库 · 商业化与履约）",
        "产品形态：付费 H5 测试（¥1.99 / 次，小红书店铺自动发货）",
        "核心策略：轻量 MVP · 可分享 · 付费单次 · 规则评分",
    ]):
        r = p.add_run(line)
        r.font.size = Pt(10)
        r.font.color.rgb = GREY
        r.font.name = "Microsoft YaHei"
        if i < 2:
            r.add_break()

    # ---------------- 文档说明 ----------------
    h1(doc, "文档说明")
    para(doc, "本文档将此前围绕产品定位、测试结构、题目设计、评分逻辑、结果文案、视觉方向、技术实现与商业化链路的讨论整理为一份可执行 PRD。文档以最新修订方案为准；"
              "v1.1 改题库与评分标准，v1.2 补商业化与履约链路（¥1.99 单次付费、小红书店铺自动发货、口令式交付），其余章节维持原方案。")
    para(doc, "产品定位说明：这是一个娱乐性、轻量化的自我观察测试，不是心理测评工具，也不用于诊断或判断用户的心理健康状态。")
    para(doc, "商业化定位说明：按单次付费的虚拟内容售卖（¥1.99），不承诺准确率、不做诊断式表述；交付形态对齐已被市场验证的做法——"
              "小红书店铺下单 → 自动发货一条消息 → 链接 + 口令 → 复制到浏览器打开 → 直接测。")

    h2(doc, "v1.2 修订范围（商业化与履约）")
    para(doc, "对标案例：同类“历史人物测试”在小红书以 ¥0.99 售出 13 万+ 单，链路是“笔记 → 商品 → 付款后自动发货（链接 + 验证码）→ "
              "复制到浏览器 → 直接测 → 截图分享”。这条链路已经被市场验证，本方案沿用它的结构，只替换交付物与价格（¥1.99）。")
    bullets(doc, [
        "新增第 9 节“商业化与履约”：商品页要素、自动发货模板、口令与授权、落地页、复访、售后、埋点、合规；原 9–11 节顺延为 10–12 节。",
        "定价与渠道：¥1.99 / 单次，小红书店铺虚拟商品，付款后自动发货；不做会员、订阅、多档 SKU、自建支付。",
        "交付形态：一条消息 = 专属链接 + 6 位口令 + 4 条提示（复制到浏览器 / 口令不能有空格 / 不限次数回看 / 有问题找客服）。",
        "口令只防误入、不防转发：全商品共用一个口令，前端校验，不做一次性核销、不做设备绑定；1.99 的客单价上，防转发的收益低于误伤成本。",
        "无后端：答题进度与结果存 localStorage，换设备重新答题不计费，分享卡前端生成；不需要数据库与账号体系，与 §8 的技术选型一致。",
        "分享卡不放二维码或微信号，只放测试名与搜索词，避免站外导流风险。",
    ])

    h2(doc, "v1.3 修订范围（题库锁定）")
    bullets(doc, [
        "题库重写为 16 题（线上 Q1–Q8、私下 Q9–Q16），文案改为“抽象幽默 × 真实场景 × 轻微扎心”；v1.1 的 12 题题号与文案作废，文档内不再引用。",
        "每题 4 个选项的强度恒为 0/1/1/2；每组每种类型各 2 个 0 分、4 个 1 分、2 个 2 分，合计 8 分（满分 16）。选满任一类型时 E / D = 50，两端仍可达 100 / 0。",
        "E、D 的分母由 12 改为 16；反差公式、双标签规则、20 分方向阈值、以及“0 分仍是该类型行为”的判定口径继续沿用 v1.1。",
        "完答率目标从 85% 下调到 80%，并加两条降低题量感的设计：4 题一屏的进度提示、第 8 题后的过渡句（“下面问点更私人的”）。",
        "商业化与履约（v1.2）的结构不变，只把文案里的题数与时长改为“16 题 / 3 分钟”。",
        "结果页的 16 种组合文案仍在评审、暂未定稿：第 6 节维持模块化占位，定稿后整节替换，评分字段与数据结构不变。",
    ])

    para(doc, "开发准入：第 4 节题库、5.3 与 5.4 矩阵、4.3 与 4.5 分布必须由同一份配置计算并完全一致，"
              "且 5.5 的双标签与 5.6 的 20 分阈值已实现；在此之前不进入开发排期。")

    # ---------------- 1 产品概述 ----------------
    h1(doc, "1. 产品概述")
    h2(doc, "1.1 产品定位")
    para(doc, "通过 16 道生活化情境题，推断用户在社交平台上呈现的线上人设，以及其私下更容易出现的内耗模式，并用“反差指数”呈现线上表达投入与私下精力消耗之间的差距。")
    para(doc, "售卖形态：¥1.99 / 单次，付费后立即开测，一次购买不限次数回看同一结果；不在站内做免费版本，也不做会员或订阅。")

    h2(doc, "1.2 核心体验")
    bullets(doc, [
        "用户在小红书商品页以 ¥1.99 下单，付款后由店铺自动发货一条消息，内含专属链接与 6 位口令。",
        "用户复制链接到浏览器打开（小红书内可能拦截），输入口令或直接点带口令的链接进入落地页。",
        "用户完成 16 道单选题，每题 4 个选项，每次只展示一道题。",
        "系统分别计算线上人设、私下内耗类型、对外用力分、私下消耗分和反差指数。",
        "结果页展示人设与内耗组合、简短解释、温和建议，以及可保存/分享的结果卡。",
        "评分完全由本地固定规则完成；AI 仅可选地润色一条个性化连接文案，不参与任何评分或分类。",
    ])

    h2(doc, "1.3 产品目标")
    table(doc, ["目标", "说明"], [
        ["低成本上线", "静态 H5，不依赖账号体系、数据库或复杂后端；收款与发货由小红书店铺承担。"],
        ["单均可交付", "¥1.99 客单价下不能有人工环节：口令、链接、结果、回看都自助完成，每百单人工咨询低于 3 次。"],
        ["具备传播性", "结果足够具体、有趣、有反差，用户愿意截图或发到社交平台。"],
        ["降低答题负担", "16 道情境题，避免直接询问用户“你是不是某种人”；尽量通过行为推断。"],
        ["结果可信且稳定", "固定题库与确定性评分，同一组答案永远得到相同结果。"],
    ], widths=[1.8, 5.1], first_col_left=True)

    h2(doc, "1.4 非目标（MVP 不做）")
    bullets(doc, [
        "不做通用测试平台或可配置题库后台。",
        "不做登录、用户系统、历史记录、社交关系、好友匹配。",
        "不做 AI 动态出题、AI 判定类型或 AI 生成角色立绘。",
        "不做会员、订阅、多档定价、优惠券体系或自建支付；收款与发货由小红书店铺完成，本站只做口令校验与测试。",
        "不做复杂数据分析后台与长期内容运营工具。",
    ])

    # ---------------- 2 流程 ----------------
    h1(doc, "2. 用户流程与页面结构")
    para(doc, "完整链路为：小红书笔记 → 商品页（¥1.99）→ 付款后自动发货 → 落地页 → 16 题 → 结果页 → 分享卡。"
              "本站在链路中的职责只有“收口令、出题目、算结果、出分享卡”；收款、订单、发货由小红书店铺承担。")
    table(doc, ["页面", "核心内容", "交互要求"], [
        ["商品页（小红书内）", "测试名、3:4 主图、¥1.99、样例结果图、“付款后自动发货”", "标题与 H5 一致便于搜索；写明娱乐属性与“不支持无理由退换”。"],
        ["自动发货消息（小红书客服消息）", "专属链接 + 6 位口令 + 4 条提示", "模板固定见 9.2；链接与口令可一键复制。"],
        ["落地页", "标题、一句话说明、口令输入、开始按钮", "首屏 0.5 屏；支持一键粘贴；链接带口令时自动校验并跳过输入。"],
        ["答题页", "当前题目、4 个选项、答题进度", "一次一题；选择后有按下反馈并进入下一题；支持返回修改；中断后可续答。"],
        ["分析过场", "短暂分析动画、进度/状态提示", "1–2 秒即可；不做长时间等待，不伪装复杂 AI 运算。"],
        ["结果页", "人设、内耗、反差指数、解释、建议", "信息层级清楚；结果可读、可分享；双标签时两个标签都要出现；刷新直接回到结果。"],
        ["分享卡", "测试名、双标签、E/D/G 数值、方向、连接句", "建议 1080×1440（3:4）PNG；支持保存图片和复制分享文案；不放二维码。"],
    ], widths=[1.35, 2.65, 2.9], first_col_left=True)

    # ---------------- 3 结构与分类 ----------------
    h1(doc, "3. 测试结构与分类体系")
    h2(doc, "3.1 总体结构")
    para(doc, "共 16 题，分为两个独立题组。Q1–Q8 推断线上人设；Q9–Q16 推断私下内耗。每道题的选项同时携带“类型分”和“强度分”，两者独立计算。")
    table(doc, ["题组", "题目范围", "类型维度", "强度维度"], [
        ["线上表达", "Q1–Q8", "精致策展 J / 松弛营业 M / 进度播报 G / 气氛组 F", "对外用力 0–2 分"],
        ["私下行为", "Q9–Q16", "讨好 T / 完美 P / 比较 C / 关机 O", "私下消耗 0–2 分"],
    ], widths=[1.0, 1.1, 3.1, 1.7], first_col_left=True)
    para(doc, "每题 4 个选项分别对应本组 4 个类型，每个类型在每题中正好出现一次；因此“选满某一种类型”是一种可被显式测试的极端答案，见 4.3 与附录 B。")

    h2(doc, "3.2 线上人设定义")
    table(doc, ["代码", "类型", "描述/定位"], [
        ["J", "精致策展", "生活质感管理员；重视呈现、审美、整体风格。"],
        ["M", "松弛营业", "随性生活记录者；不强调固定更新和精细包装，但不等于不投入。"],
        ["G", "进度播报", "人生进度记录者；倾向分享阶段成果、计划和进展。"],
        ["F", "气氛组", "互联网快乐供应商；倾向分享有趣瞬间、段子和轻松氛围。"],
    ], widths=[0.7, 1.3, 4.9], first_col_left=True)

    h2(doc, "3.3 私下内耗定义")
    table(doc, ["代码", "类型", "描述/典型行为"], [
        ["T", "讨好型", "把别人的感受放得太靠前；不想答应也先答应，关系冷淡时先反省自己。"],
        ["P", "完美型", "事情完成后仍反复检查；不允许留下“不够好”的痕迹。"],
        ["C", "比较型", "容易被他人的进度或表现打乱自己的节奏，用别人的时间表衡量自己。"],
        ["O", "关机型", "压力大时倾向暂时回避、拖延或关闭感受；这一类型不等于问题本身，强度分只衡量这一次占用了多少精力。"],
    ], widths=[0.7, 1.3, 4.9], first_col_left=True)

    # ---------------- 4 题库 ----------------
    h1(doc, "4. 题库与强度标注")
    h2(doc, "4.1 标注规范")
    bullets(doc, [
        "每题 4 个选项，分别对应本组 4 个类型，每个类型在每题中正好出现一次。",
        "每个选项行末标注〔类型代码 · 强度分〕，供开发配置与验收核对；面向用户的界面不显示代码和分数。",
        "强度分 0/1/2 描述的是“做这件事时额外占用多少精力”，与该选项属于哪个类型无关；禁止由选项字母或类型代码推导分数。",
        "第 4 节是题库的唯一事实来源：5.3、5.4 的矩阵与 4.3、4.5 的分布均由这里的标注计算得出，改题必须整节同步重算。",
    ])

    h2(doc, "4.2 线上人设题库（Q1–Q8）")
    for q in Q.PERSONA_QUESTIONS:
        question(doc, q)
    spacer(doc)

    h2(doc, "4.3 线上人设强度分布（由 4.2 计算）")
    rows = []
    for t in Q.PERSONAS:
        d = PERSONA_DIST[t]
        rows.append([t, d[0], d[1], d[2], d["sum"], Q.e_from_total(d["sum"])])
    table(doc, ["人设", "0 分选项", "1 分选项", "2 分选项", "八题合计", "选满该人设时 E"], rows,
          widths=[0.85, 1.05, 1.05, 1.05, 1.15, 1.75], first_col_left=True)
    sums = {PERSONA_DIST[t]["sum"] for t in Q.PERSONAS}
    counts = {(PERSONA_DIST[t][0], PERSONA_DIST[t][1], PERSONA_DIST[t][2]) for t in Q.PERSONAS}
    assert len(sums) == 1 and len(counts) == 1, (sums, counts)
    n0, n1, n2 = counts.pop()
    para(doc, f"四种人设的八题强度合计均为 {sums.pop()} 分（上限 16 分），且各自都含 {n0} 个 0 分、"
              f"{n1} 个 1 分、{n2} 个 2 分选项。这意味着“选满任意一种人设”都会得到 E = "
              f"{Q.e_from_total(PERSONA_DIST['J']['sum'])}，既不会是 0 也不会是 100——对外用力由同一人设在具体情境里投入多少决定，不是人设分类的影子。")
    para(doc, "反过来，每种人设内部都有明显的高低差：J 的 2 分是挑九张调色排序（Q3-A）、拍工位夜景调色（Q7-B），0 分是甩张旧图、套个滤镜不折腾（Q1-D、Q5-A）；"
              "M 的 2 分是“刻意做成随手”——连夜补发一条岁月静好、提前占位换衣服却发“随便听听”（Q4-A、Q8-A），0 分是笑完就过、拆完扔桌上（Q2-A、Q6-A）。"
              "松弛可以高用力，精致也可以不额外加工，这正是本题组要测的东西。")

    h2(doc, "4.4 私下内耗题库（Q9–Q16）")
    for q in Q.BURNOUT_QUESTIONS:
        question(doc, q)
    spacer(doc)

    h2(doc, "4.5 私下消耗强度分布（由 4.4 计算）")
    rows = []
    for t in Q.BURNOUTS:
        d = BURNOUT_DIST[t]
        rows.append([t, d[0], d[1], d[2], d["sum"], Q.e_from_total(d["sum"])])
    table(doc, ["类型", "0 分选项", "1 分选项", "2 分选项", "八题合计", "选满该类型时 D"], rows,
          widths=[0.85, 1.05, 1.05, 1.05, 1.15, 1.75], first_col_left=True)
    para(doc, "四种内耗类型同样各 2 个 0 分、4 个 1 分、2 个 2 分，合计 8 分，保证“同一种内耗，也有人这次没怎么耗神”可以被表达出来。"
              "两侧都收成 8 分，是为了让 E 与 D 落在同一尺度上可比，而不是让某个类型天然更耗。")

    # ---------------- 5 评分规则 ----------------
    h1(doc, "5. 评分规则")
    h2(doc, "5.1 类型分")
    bullets(doc, [
        "每道题只有一个选项被选中，该选项对应的类型获得 +1 类型分。",
        "Q1–Q8 分别累计 J/M/G/F；最高分类型为线上主类型，并列时按 5.5 处理。",
        "Q9–Q16 分别累计 T/P/C/O；最高分类型为私下主类型，并列时按 5.5 处理。",
        "类型分只用于确定类型，不代表行为强度。",
    ])

    h2(doc, "5.2 强度分")
    para(doc, "每个选项同时配置 0、1、2 三档强度分，三档的含义固定：")
    bullets(doc, [
        "0 分：这个类型的行为确实发生了，但这一次几乎不额外占用精力，做起来很轻。",
        "1 分：有一定投入，或有一点反复，但没有明显占住注意力。",
        "2 分：明显投入、反复处理，或较强的心理占用。",
    ])
    para(doc, "0 分不等于“健康”“处理得好”，也不等于“没有这个类型的行为”。例如关机型看到不想处理的消息就把窗口关掉（Q12-D）、"
              "凌晨把 App 划走（Q16-D）；完美型只在脑子里过一遍有没有漏页（Q10-A），答应前先问清楚要做什么（Q14-B）；"
              "这些都是该类型的行为，只是这一次没有额外耗神。")
    para(doc, "反过来，把本来健康的动作记到某个类型上会让判断失真：主动休息、主动收尾、按预设标准检查一遍就结束、只做最重要的三件事，"
              "都不属于任何内耗类型，不能靠 0 分把它们塞进 T/P/C/O——那会把能停下来的人判成内耗型，是明确禁止的配置错误。")
    para(doc, "判断方法：先问“这个动作是不是该类型的典型行为”，再问“这一次花了多少精力”。两个问题都必须成立才计分；"
              "只满足“低消耗”而行为本身不是该类型的选项，必须换掉。")
    para(doc, "强度分不由类型代码或选项字母决定；同一种类型在八道题里必须同时出现 0、1、2 三种强度，见 4.3、4.5。")

    h2(doc, "5.3 对外用力矩阵（Q1–Q8，由 4.2 生成）")
    rows = [[q["id"]] + [PERSONA_MATRIX[q["id"]][L] for L in LETTERS] for q in Q.PERSONA_QUESTIONS]
    table(doc, ["题目", "A", "B", "C", "D"], rows, widths=[1.0, 1.475, 1.475, 1.475, 1.475], first_col_left=True)
    para(doc, "本表是 4.2 题库的机械视图，与题面行末标注逐格对应，不得手工维护第二个版本；改题后以题库重新生成本表。")
    para(doc, f"核对：四种人设的强度合计均为 {PERSONA_DIST['J']['sum']} 分（各含 {n0} 个 0 分、{n1} 个 1 分、{n2} 个 2 分选项），"
              f"选满任一人设时 E = {Q.e_from_total(PERSONA_DIST['J']['sum'])}；"
              "每题都选 2 分选项时 E = 100，每题都选 0 分选项时 E = 0，两端仍然可达。")

    h2(doc, "5.4 私下消耗矩阵（Q9–Q16，由 4.4 生成）")
    rows = [[q["id"]] + [BURNOUT_MATRIX[q["id"]][L] for L in LETTERS] for q in Q.BURNOUT_QUESTIONS]
    table(doc, ["题目", "A", "B", "C", "D"], rows, widths=[1.0, 1.475, 1.475, 1.475, 1.475], first_col_left=True)
    para(doc, "本表同样是 4.4 题库的机械视图。核对：T、P、C、O 四种内耗均覆盖 0、1、2 分，且各 2 个 0 分、4 个 1 分、2 个 2 分；"
              "改题后由题库重新生成本表，不手工维护。")
    para(doc, "低分选项要经得起追问：Q9-A 是“秒回在，哪怕自己正忙”，讨好行为成立、只是没多想（0 分）；"
              "Q14-B 是“先问清楚要做什么、确认时间再答应”，完美倾向成立、但只花了一句话（0 分）；"
              "Q12-D 与 Q16-D 分别是关掉聊天窗口和划走 App，都是关机行为，不是健康休息。")

    h2(doc, "5.5 平局处理")
    numlist(doc, [
        "先取类型分最高的类型。最高分唯一时，正常输出单标签。",
        "最高分出现并列时，全部保留为并列双标签（或并列多标签），不做淘汰、不做隐含扣分、不因“只能展示一个”而追加第二层规则。",
        "并列标签的先后顺序：先比各自拿到的 2 分强度行为次数，多者写在前面；仍相同则比该类型最后一次被选中的题号，靠后者写在前面；仍相同则按 J→M→G→F、T→P→C→O 的固定顺序排列。顺序只决定谁写在前面，不决定谁被删除。",
        "结果页、分享卡、数据结构与埋点都必须支持双标签：主类型字段为数组，长度为 2 时同时渲染两个标签。",
    ])
    para(doc, "同一份答案必须得到稳定、可复现的结果。上述顺序规则是确定性的，不存在随机或按字母随机取舍。"
              "题目结构上，每题只能选一个类型，因此“最后一次出现的题号”天然只用来排序，不用来做淘汰。")

    h2(doc, "5.6 反差指数")
    para(doc, "反差指数衡量线上表达投入与私下精力消耗之间的差距，不是人设类型之间的距离，也不是“虚伪指数”。")
    table(doc, ["指标", "计算方式", "含义"], [
        ["E：对外用力分", "round（对外强度总分 ÷ 16 × 100）", "线上呈现时投入的精力程度"],
        ["D：私下消耗分", "round（私下强度总分 ÷ 16 × 100）", "独处/私下行为带来的消耗程度"],
        ["G：反差指数", "|E − D|", "线上与私下两种强度的差距"],
    ], widths=[1.4, 2.7, 2.8], first_col_left=True)
    para(doc, "先分别将 E、D 四舍五入为整数，再计算 G，确保分享卡上的三个数字可以直接核对。三项数值均为 0–100。")

    table(doc, ["方向判断", "规则", "展示文案"], [
        ["线上更用力", "E − D ≥ 20", "线上比私下更用力"],
        ["私下更消耗", "D − E ≥ 20", "私下比线上更消耗"],
        ["内外同频", "|E − D| < 20", "线上线下比较同频"],
    ], widths=[1.4, 2.0, 3.5], first_col_left=True)
    para(doc, "方向阈值与档位划分对齐：方向判断只使用 20 这一条线，不再单独使用 6 分阈值。"
              "这样“差 6 分就说更用力”和“0–19 叫内外同频”不会同时打在同一个人身上；实现时方向判断与档位判断共用同一个常量 threshold = 20。")

    table(doc, ["反差指数区间", "档位", "文案"], [
        ["0–19", "内外同频", "线上线下基本是同一个频道。"],
        ["20–39", "轻微反差", "偶尔营业，但还算自在。"],
        ["40–59", "明显反差", "一个负责呈现，一个负责消化。"],
        ["60–79", "双面营业", "线上有自己的剧本，线下有自己的加班。"],
        ["80–100", "高强度反差", "外面看起来一切正常，里面已经开了好几场会。"],
    ], widths=[1.5, 1.4, 4.0], first_col_left=True)

    # ---------------- 6 结果与文案 ----------------
    h1(doc, "6. 结果页与文案系统")
    h2(doc, "6.1 结果组合")
    para(doc, "4 种线上人设 × 4 种私下内耗，共 16 种组合。出现并列标签时，两个模块的文案都要出现，不新增一套“并列专属”文案。")
    para(doc, "文案状态：16 种组合的结果文案正在评审（待定）。定稿前，6.2、6.3 的模块文案只作占位——开发可以按此搭页面结构与样式，但不要把具体句子当成终稿；"
              "定稿后本节整体替换为组合文案，评分字段、数据结构与分享卡版式不变。")

    h2(doc, "6.2 人设文案")
    table(doc, ["代码", "结果标题", "一句话文案"], [
        ["J", "精致策展人", "你不是在发动态，你是在给生活做视觉编辑。"],
        ["M", "松弛营业员", "你的社交主页没有 KPI，只有偶尔上线的本人。"],
        ["G", "进度播报员", "你的人生正在持续更新，欢迎查看最新版本。"],
        ["F", "气氛组组长", "你不一定在输出内容，但你一定在努力输出快乐。"],
    ], widths=[0.8, 1.7, 4.4], first_col_left=True)

    h2(doc, "6.3 内耗文案与建议")
    table(doc, ["代码", "结果标题", "解释", "温和建议"], [
        ["T", "讨好型", "把别人的感受放太靠前，自己的需求总在排队。", "练习从小事开始表达“不方便”或“这次不行”。"],
        ["P", "完美型", "事情已经完成，大脑却还在后台返工。", "试着接受“达到要求”也是一种完成。"],
        ["C", "比较型", "容易拿别人的进度衡量自己，忘了每个人的时间表不同。", "别把别人的时间表当成自己的截止日期。"],
        ["O", "关机型", "压力太大时先把事情关掉，暂时不去面对。", "先完成一个两分钟的小动作，让自己重新启动。"],
    ], widths=[0.7, 1.1, 2.7, 2.4], first_col_left=True)

    h2(doc, "6.4 连接句生成")
    bullets(doc, [
        "连接句用于解释线上人设与私下内耗如何同时存在，不强行制造矛盾或给用户贴负面标签。",
        "建议长度 25–45 个汉字，语气轻松、有观察感，避免诊断式表达。",
        "AI 只接收已计算好的标签（最多两个）和强度信息，生成连接句；不传入全部原始答案为默认方案。",
        "AI 不得更改分类、分数或反差指数，不得诊断心理疾病、推断用户未提供的信息或羞辱用户。",
        "AI 请求失败、超时或未配置时，使用本地固定模板，保证结果页完整可用。",
    ])

    # ---------------- 7 视觉 ----------------
    h1(doc, "7. 视觉与交互规范")
    h2(doc, "7.1 视觉方向")
    para(doc, "整体采用“复古互联网档案室”方向：1998 年个人主页 × 旧桌面操作系统 × 趣味用户档案。目标是有趣、容易截图传播，同时避免做成过度文艺或沉重的心理测评。")
    table(doc, ["元素", "设计建议"], [
        ["主色", "米黄色、灰白、深墨绿、暗红、复古蓝。"],
        ["界面语言", "窗口边框、像素图标、立体按钮、弹窗、进度条、旧式系统提示。"],
        ["首页", "像打开一台旧电脑或个人主页，突出测试标题和开始按钮。"],
        ["答题页", "桌面窗口式题目容器；进度条明确；选项有按下/选中反馈。"],
        ["结果页", "像一份生成的个人档案/系统诊断报告；重点突出双标签和反差指数。"],
        ["动效", "沉浸但克制；按钮反馈、窗口切换、结果分析过场 1–2 秒。"],
    ], widths=[1.2, 5.7], first_col_left=True)

    h2(doc, "7.2 文案调性")
    para(doc, "三段式情绪节奏：前面好笑、中间扎心、最后温柔。不要全程玩梗，也不要让用户感到被批评或被诊断。")

    h2(doc, "7.3 分享卡")
    bullets(doc, [
        "建议画布尺寸 1080 × 1440 px，比例 3:4，导出 PNG。",
        "必须展示：测试名称、线上人设、私下内耗类型、E 对外用力分、D 私下消耗分、G 反差指数、方向文案、连接句和产品标识。并列时两个标签同时展示。",
        "必须同时展示 E、D 和 G，不能只显示绝对差值；例如 90/20 与 20/90 的反差数值相同，但含义不同。",
        "不放二维码、微信号或外部链接，只放测试名与搜索词（如“小红书搜：×× 人设测试”），避免站外导流风险。",
        "提供保存结果图片与复制分享文案；分享卡排版应优先适配手机截图和社交平台信息流。",
    ])

    # ---------------- 8 技术 ----------------
    h1(doc, "8. 技术实现建议")
    table(doc, ["模块", "建议方案", "说明"], [
        ["前端", "React + TypeScript + Vite", "适合快速开发与静态部署。"],
        ["样式", "Tailwind CSS + 自定义 CSS", "快速搭建复古窗口、按钮和响应式布局。"],
        ["动效", "CSS Animation 或 Framer Motion", "仅实现必要的转场和反馈。"],
        ["评分", "本地 TypeScript 纯函数", "固定题库、固定映射、确定性计算；便于单元测试。"],
        ["分享图", "html-to-image", "将结果卡 DOM 导出为 PNG，不需要服务端渲染。"],
        ["AI 文案（可选）", "轻量 API 请求", "只生成连接句；失败时回退本地模板。"],
        ["交付 / 口令", "静态 config.json + 前端校验", "全商品一个口令，改口令只换配置文件，不发版；不做一次性核销。"],
        ["数据存储", "localStorage", "答题进度与结果各存一份；无数据库、无账号，换设备重新答题不计费。"],
        ["站点托管", "静态托管 + CDN（Vite 构建产物）", "纯静态，无服务端逻辑；链接路径固定不随版本变化。"],
    ], widths=[1.4, 2.5, 3.0], first_col_left=True)

    h2(doc, "8.1 建议的数据结构")
    code_block(doc, [
        "type Persona = 'J' | 'M' | 'G' | 'F';",
        "type Burnout = 'T' | 'P' | 'C' | 'O';",
        "",
        "type Option = {",
        "  id: string;              // e.g. Q1-A",
        "  label: string;",
        "  type: Persona | Burnout;",
        "  intensity: 0 | 1 | 2;    // 取自第 4 节题面标注，不得从字母推导",
        "};",
        "",
        "type Question = {",
        "  id: string;              // Q1 ... Q16",
        "  group: 'persona' | 'burnout';",
        "  title: string;",
        "  options: Option[];",
        "};",
        "",
        "type TestResult = {",
        "  persona: Persona[];      // 并列时长度 > 1，顺序见 5.5",
        "  burnout: Burnout[];      // 并列时长度 > 1，顺序见 5.5",
        "  externalEffort: number;  // E, 0–100",
        "  privateDrain: number;    // D, 0–100",
        "  contrast: number;        // G, 0–100",
        "  direction: 'external' | 'private' | 'balanced';  // threshold = 20",
        "};",
        "",
        "type Access = {",
        "  code: string;            // 6 位口令，全商品共用",
        "  productId: string;       // 对应小红书商品",
        "};",
        "",
        "type StoredResult = TestResult & {",
        "  version: string;         // 题库版本，用于判定缓存是否失效",
        "  createdAt: number;",
        "};",
    ])
    spacer(doc)

    # ---------------- 9 商业化与履约 ----------------
    h1(doc, "9. 商业化与履约")
    para(doc, "这一节定义“用户怎么用 ¥1.99 换到一次完整体验”。链路沿用已被验证的结构（笔记 → 商品 → 自动发货 → 复制到浏览器 → 测试 → 截图分享），"
              "本站不自建支付、不做账号、不做核销后端。")

    h2(doc, "9.1 商品页（小红书内）")
    table(doc, ["元素", "内容", "说明"], [
        ["标题", "你的线上人设，是靠哪种内耗撑起来的", "与 H5 标题一致，便于搜索与售后对账。"],
        ["价格", "¥1.99 / 单次", "不设 SKU 档位、不做限时折扣，避免“等降价”心理。"],
        ["主图", "3:4：测试名 + 一张分享卡样例", "首图决定点击率；样例卡要露出双标签和反差指数。"],
        ["卖点", "① 16 道生活情境题，3 分钟 ② 人设 + 内耗双标签 ③ 可保存分享卡", "不超过三条，手机上一屏看完。"],
        ["保障标签", "付款后自动发货、不支持无理由退换", "平台字段必须设置，与 9.6 的退换口径一致。"],
        ["声明", "娱乐性自我观察，非心理测评", "商品页与落地页都要有，口径与 1.1、7.2 一致。"],
    ], widths=[1.05, 3.15, 2.7], first_col_left=True)

    h2(doc, "9.2 交付链路与自动发货模板")
    table(doc, ["环节", "承载", "关键动作", "失败兜底"], [
        ["1 笔记", "小红书笔记", "情绪钩子 + 分享卡样例 + 话题标签", "—"],
        ["2 下单", "小红书商品", "¥1.99，付款后自动发货", "—"],
        ["3 发货", "店铺自动发货 / 自动回复", "固定模板：链接 + 口令 + 4 条提示", "未收到 → 客服会话里自动重发"],
        ["4 打开", "落地页", "输口令，或链接带 ?c= 直接校验", "小红书内打不开 → 提示复制到浏览器"],
        ["5 答题", "H5", "16 题，一次一题，可返回", "中途退出 → 续答"],
        ["6 结果", "结果页", "双标签 + E/D/G + 方向 + 连接句 + 分享卡", "刷新 → 直接回到结果"],
        ["7 复访", "同一链接", "不限次数，随时回看", "换设备 → 重新答题，不计费"],
        ["8 复购", "发货文案 / 结果页", "好评返利换下一个测试", "—"],
    ], widths=[0.8, 1.75, 2.5, 1.85], first_col_left=True)

    para(doc, "自动发货模板（开发与运营直接照抄，替换域名与口令）：").paragraph_format.keep_with_next = True
    code_block(doc, [
        "商品已发货",
        "发货链接：https://<短域名>/t/",
        "验证码：482913",
        "",
        "复制到浏览器打开（小红书内可能打不开）",
        "验证码不能有空格",
        "测试不限次数和时间，随时可以回来重看",
        "有任何问题请第一时间联系客服，帮您解决～",
        "祝宝宝生活愉快！星+10 字带图好萍，送下一个测试",
    ], mono=False)
    para(doc, "模板的四个要点：链接单独一行且可复制；口令单独一行、说明不能带空格；“不限次数”必须写明（这一句能消掉大部分“链接失效怎么办”的咨询）；"
              "好评返利指向下一个测试，不返现金。")

    h2(doc, "9.3 口令与授权")
    table(doc, ["决策项", "取值", "理由"], [
        ["口令位数", "6 位数字", "像个凭证，不用记，也不会被当成密码。"],
        ["口令范围", "单个商品一个口令，全部买家共用", "一单一码会把客服量推高，1.99 承接不了。"],
        ["校验位置", "前端校验（config.json 常量）", "无后端、无数据库；被绕过最多少卖几单。"],
        ["有效期", "长期有效；需要时整体轮换", "发货消息已经发出去，链接与口令要长期可用。"],
        ["核销", "不做一次性核销、不做设备绑定", "与“不限次数”一致，直接砍掉最大一块客诉。"],
        ["防转发", "只做“防误入”，不追求防转发", "1.99 的防白嫖收益低于误伤与客服成本。"],
    ], widths=[1.15, 2.55, 3.2], first_col_left=True)
    para(doc, "授权模型要说清：口令不是版权保护，它是“确认你从哪来”的弱凭证。真正的护城河是小红书商品页与自动发货的转化链路，不是口令强度——"
              "所以不为它做服务端核销、设备指纹或人工审核。")
    para(doc, "链接资产原则：发货链接一旦发出去就是永久资产，路径固定（如 /t/），改内容不改路径，不把版本号写进 URL。")

    h2(doc, "9.4 落地页")
    bullets(doc, [
        "首屏 0.5 屏：测试名 + 一句话（16 道生活情境题，3 分钟）+ 口令输入 + “开始测试”。",
        "口令输入框用数字键盘（inputmode=numeric），右侧放“粘贴”按钮（读剪贴板），把输入成本压到一次点击。",
        "链接带 ?c=<口令> 时自动校验：通过则直接进入 Q1，不显示输入框。",
        "检测到小红书内置浏览器 UA 时，首屏顶部提示“如无法开始，点右上角 → 在浏览器打开”。",
        "错误提示只有一句“口令不对，检查一下有没有多余的空格”，并给出客服入口。",
        "底部固定：娱乐性声明 + 客服入口，不放大段文案。",
    ])

    h2(doc, "9.5 复访与结果留存")
    bullets(doc, [
        "答题中把进度写入 localStorage（quiz_progress_v1），退出再进从上次那题继续。",
        "完答把结果写入 localStorage（quiz_result_v1），结果页优先读缓存，刷新直接回到结果。",
        "缓存带题库版本号：题库版本变化时旧缓存失效并重新答题，避免旧分数与新题库混用。",
        "清缓存或换设备 → 重新答题，不重复收费；这一点靠发货文案里的“不限次数”兜住预期。",
        "分享卡在前端生成；生成失败时保留“复制分享文案”作为兜底。",
    ])

    h2(doc, "9.6 售后与客服（目标：零人工）")
    table(doc, ["高频问题", "自助方案"], [
        ["链接打不开", "发货文案已提示“复制到浏览器”；落地页按 UA 提示打开方式。"],
        ["口令报错", "一键粘贴；提示不要带空格；页面显示口令样例格式。"],
        ["想再看结果", "同一链接回去，缓存命中直接出结果。"],
        ["想再测一次", "免费重测（清缓存或换浏览器），不额外收费。"],
        ["想要更多", "晒单 + 10 字带图好评，联系客服领下一个测试。"],
    ], widths=[1.6, 5.3], first_col_left=True)
    para(doc, "红线：每 100 单人工咨询不超过 3 次。连续两周超过，先改文案与自助入口，不加客服人力。")

    h2(doc, "9.7 成本与可行性")
    table(doc, ["项", "单均"], [
        ["收入", "1.99"],
        ["平台佣金（虚拟商品约 2%，以平台实际为准）", "−0.04"],
        ["静态托管 + CDN", "≈0"],
        ["客服（按每百单 3 次、每次 0.6 元估）", "−0.02"],
        ["单均净收入", "≈1.93"],
    ], widths=[4.4, 2.5], first_col_left=True)
    para(doc, "1.99 的模型成立的前提是“零人工 + 零后端”。任何需要人工介入的环节（审核、补发核对、退款沟通）都会把这单做亏，"
              "所以 9.6 的自助路径与 9.3 的弱口令是一起成立的，不能只做一半。")

    h2(doc, "9.8 指标与埋点")
    table(doc, ["指标", "定义", "目标"], [
        ["商品页 → 下单", "订单数 / 商品页访问", "≥5%（平台侧查看）"],
        ["下单 → 打开", "落地页访问 / 订单数", "≥70%"],
        ["打开 → 开始", "开始答题数 / 落地页访问", "≥80%"],
        ["开始 → 完答", "完答数 / 开始答题数", "≥80%"],
        ["完答 → 存卡", "保存分享卡数 / 完答数", "≥30%"],
        ["口令错误率", "报错次数 / 校验次数", "≤5%"],
        ["每百单咨询", "人工咨询数 / 订单数", "≤3"],
        ["7 日复访", "7 日内二次打开 / 完答数", "≥15%"],
    ], widths=[1.6, 3.1, 2.2], first_col_left=True)
    para(doc, "埋点只要 6 个事件：landing_view、code_submit（带 success/fail）、quiz_start、quiz_finish、card_save、share_copy；不上重型分析 SDK。")

    h2(doc, "9.9 合规与文案红线")
    bullets(doc, [
        "商品页、落地页、结果页都要有“娱乐性自我观察，不是心理测评”的声明。",
        "不承诺准确率，不使用“诊断”“病症”“人格缺陷”等表述，与 12. 风险一节一致。",
        "虚拟内容一经解锁不支持无理由退换，必须在商品页写明；补偿方式是免费重测，不是退款。",
        "分享卡不放二维码、微信号或外部链接，只放测试名与搜索词，避免站外导流风险。",
        "笔记与商品文案不出现“免费”“包准”“百分百”等表述。",
        "好评返利只送自有测试，不返现金，不诱导虚假评价。",
    ])

    # ---------------- 10 验收 ----------------
    h1(doc, "10. 验收标准")
    bullets(doc, [
        "□ 完成 16 道题后能够生成结果；每题只允许选择一个选项。",
        "□ Q1–Q8 只参与线上人设类型分和对外用力分；Q9–Q16 只参与内耗类型分和私下消耗分。",
        "□ 类型分与强度分独立；同一种类型的六个选项必须同时包含 0、1、2 三档，且分数不得由字母或类型推导。",
        "□ 四种线上人设的八题强度合计相等（均为 8 分）；实测“每题都选同一人设的选项”时 E = 50，不出现固定的 E = 0 或 E = 100。",
        "□ 每题都选 2 分选项时 E = 100、每题都选 0 分选项时 E = 0，两端仍然可达。",
        "□ 每一种内耗类型在其题组内至少各有一次 0、1、2 分机会。",
        "□ 0 分选项必须是该类型的真实行为（O 的关机、P 的检查倾向等），不能是“做完就停 / 主动休息 / 健康收尾”这类没有该类型特征的选项；"
        "Q9-A、Q14-B、Q12-D、Q16-D 四条要有专门的测试用例覆盖。",
        "□ 最高类型分并列时，结果页与分享卡同时展示两个标签；2 分次数与题号顺序只影响展示顺序，不减少标签数量。",
        "□ 同一组答案重复计算，结果必须完全一致。",
        "□ E、D、G 的数值范围为 0–100；G = |E − D|，且先四舍五入 E、D 再计算 G。",
        "□ 方向文案与 E/D 大小关系一致；|E − D| < 20 时显示“线上线下比较同频”，且方向判断与档位判断不得给出互相矛盾的结论。",
        "□ 结果页同时展示人设、内耗、E、D、G 和方向，不只展示反差绝对值。",
        "□ 分享卡四项信息齐全：双标签、E/D/G 数值、方向、连接句。",
        "□ AI 不可修改类型、分数和指数；AI 失败时本地模板正常展示。",
        "□ 结果图片可导出为 PNG；复制分享文案可正常使用。",
        "□ 页面在常见手机宽度下可正常答题、查看结果和保存分享卡。",
        "□ 口令错误时不进入答题，提示只有一句且不暴露正确答案；正确口令（含 ?c= 直连）一步进入 Q1。",
        "□ 答题中途退出后重新打开，能从上一次的题号继续；完答后刷新直接回到结果，不重复答题。",
        "□ 清空缓存或换设备后重新答题，不出现任何“已购买”拦截，与“不限次数”一致。",
        "□ 小红书内置浏览器打开时，首屏出现“在浏览器打开”的提示，且提示不遮挡口令输入。",
        "□ 分享卡导出 1080×1440 PNG，卡上无二维码、微信号与外部链接。",
        "□ 6 个埋点事件均能上报，且不含任何用户答案原文。",
    ])

    # ---------------- 11 优先级 ----------------
    h1(doc, "11. 开发优先级与迭代建议")
    table(doc, ["优先级", "范围", "说明"], [
        ["P0 必须完成", "题库、类型映射、强度矩阵、评分函数、落地页口令、自动发货模板、结果页、分享卡导出", "构成可发布 MVP 的闭环。"],
        ["P1 建议完成", "返回修改答案、续答与结果缓存、动效细节、复制分享文案、6 个埋点", "直接决定单均人工成本与复访。"],
        ["P2 暂缓", "AI 个性化连接句、更多主题皮肤、结果文案 A/B 测试、第二个测试商品", "先验证自然传播，再投入优化。"],
        ["明确不做", "账号、历史记录、好友匹配、动态题目、一次性核销、设备绑定", "避免 MVP 复杂化。"],
    ], widths=[1.4, 2.7, 2.8], first_col_left=True)
    para(doc, "准入条件：第 4 节题库与 5.3、5.4 矩阵一致（由同一份配置生成并通过附录 B 用例）、5.5 双标签与 5.6 的 20 分阈值已落地、"
              "9.4 口令与 9.5 缓存链路可跑通之前，不进入开发排期。")

    # ---------------- 12 风险 ----------------
    h1(doc, "12. 风险与注意事项")
    bullets(doc, [
        "测试结果是娱乐性归纳，不应使用“诊断”“病症”“人格缺陷”等表述。",
        "题目选项应尽量避免明显的“正确答案”，减少用户为了得到好看结果而刻意选择。",
        "题目文案或分数调整时，必须同步重算 4.3、4.5 的分布与 5.3、5.4 的矩阵；不得只改文案不改评分，也不得另建一份分数表。",
        "避免让某个类型与某个强度档永久绑定：四种人设的强度合计必须保持相等，否则 E 会重新变成人设的影子。",
        "双标签与 20 分阈值要一起验收：只做阈值、不做双标签，或只做双标签、阈值仍是 6 分，都会让试测反馈继续失真。",
        "AI 只负责表达润色，规则评分必须在本地可解释、可测试、可复现。",
        "分享卡应优先呈现有趣且不羞辱用户的内容，避免把“关机”等行为写成道德问题。",
        "口令会外流：接受它，不为它加服务端核销或设备绑定；一旦加，就回到“客服量压垮 1.99”的老问题。",
        "发货链接会被几万条消息引用，路径一旦发出去就不能改；换域名等于换生意，需提前定死。",
        "平台规则（虚拟商品类目、自动发货内容、站外链接）以现行规则为准，上线前二次确认，不把已被验证的案例当作永久许可。",
        "小红书内打开外部链接可能被拦截，必须把“复制到浏览器”写进发货文案与落地页提示，否则下单→打开会掉一半。",
        "虚拟商品不支持无理由退换，必须在商品页提前写明；退款沟通一次就可能吃掉十几单毛利。",
    ])

    # ---------------- 附录 A ----------------
    h1(doc, "附录 A：评分实现核对清单")
    para(doc, "强度矩阵只维护在第 4 节题库与 5.3、5.4；本附录不再复制一份分数表——上一版就是两套分数并存，导致题目和矩阵对不上。")
    bullets(doc, [
        "每个选项在配置中同时带 type 与 intensity 两个字段，取值与第 4 节题面行末标注逐一对应。",
        "评分函数只读配置，不写字母映射、不写“J 固定 2 分”之类的推导规则。",
        "单元测试的期望值由同一份配置生成，不手抄矩阵。",
        "改题后重跑分布校验：四种人设各含两个 0、两个 1、两个 2 且合计 6 分；四种内耗各自覆盖 0、1、2。",
        "双标签：类型分并列时输出数组，长度 > 1 时前端渲染多个标签；排序按 5.5，不删标签。",
        "方向：threshold = 20，方向判断与档位判断共用同一个常量，避免两套阈值并存。",
        "口令：只在前端 config.json 校验，不做服务端核销与设备绑定；改口令只换配置文件。",
        "缓存：答题进度与结果都带题库版本号；版本变化时旧缓存失效，避免旧分数与新题库混用。",
        "链接：站点路径固定（/t/），改内容不改路径；发货消息里的链接是永久资产。",
    ])

    # ---------------- 附录 B ----------------
    h1(doc, "附录 B：发布前建议测试用例")
    bullets(doc, [
        "每题都选同一人设的选项（四种人设各一次）：该人设类型分为 8、E = 50，确认人设不预测对外用力。",
        "每题都选 2 分选项：E = 100；每题都选 0 分选项：E = 0，确认两端可达。",
        "每题都选同一内耗类型的选项：该类型分最高，D 计算正确。",
        "构造 E − D ≥ 20、D − E ≥ 20、0 ≤ |E − D| ≤ 19 三种情况，验证方向文案与档位文案一致。",
        "构造 |E − D| = 19 与 20 的边界，确认方向只在 20 这一条线切换。",
        "构造类型分并列且 2 分次数不同的情况：两个标签都出现，2 分次数多者在前。",
        "构造类型分并列、2 分次数相同的情况：按最后出现题号靠后者在前，标签数量仍为 2。",
        "构造类型分并列、2 分次数与题号都相同的情况：按 J→M→G→F / T→P→C→O 固定顺序排列，仍是两个标签。",
        "检查 Q9-A、Q14-B、Q12-D、Q16-D：确认计分仍是 T / P / O / O，文案分别是“秒回在哪怕自己正忙”“先问清楚再答应”“关掉窗口”“划走 App”，不是主动休息或做完就停。",
        "关闭 AI 或模拟请求失败，确认本地连接句正常兜底。",
        "在手机端生成分享图，检查文字不溢出、数值完整、比例正确。",
        "输入错误口令：不进入答题，提示不暴露正确口令；连续错误 5 次后仍可重试（不做锁定）。",
        "链接带正确 ?c= 口令：跳过输入框直接进入 Q1；带错误 ?c=：回落到输入框并提示。",
        "答到第 7 题退出再打开：从第 7 题继续，已答答案不丢。",
        "完答后刷新、次日再打开：直接显示上次结果，不重新答题。",
        "清空 localStorage 后打开：重新答题，不出现“已购买/需再付费”拦截。",
        "小红书内置浏览器 UA 打开：首屏出现“在浏览器打开”提示，且不遮挡口令输入。",
        "分享卡导出：1080×1440 PNG，卡面无二维码、微信号、外部链接。",
        "埋点：6 个事件（landing_view / code_submit / quiz_start / quiz_finish / card_save / share_copy）均上报，且不含答案原文。",
    ])

    # ---------------- 页脚版本号 ----------------
    import re as _re
    footer = doc.sections[0].footer
    for p in footer.paragraphs:
        for r in p.runs:
            if _re.search(r"版本 1\.\d", r.text):
                r.text = _re.sub(r"版本 1\.\d", "版本 1.3", r.text)
                r.text = r.text.replace("讨论整理稿", "题库+商业化").replace("锁定前修订", "题库+商业化")

    doc.save(path_out)


if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2])
    print("saved", sys.argv[2])
