"""01 · 组件与状态：按钮三态 / 标签 / 计分卡 / 安全区。

设计坐标 750×1334，输出 2x。数值来自 tokens.json。
"""


def section(c, y, zh, en):
    ink = c.tokens["color"]["ink"]
    sub = c.tokens["color"]["inkSub"]
    c.text(zh, 48, y, 26, ink, True, "lm")
    c.text(en, 702, y, 20, sub, False, "rm")
    c.line(48, y + 24, 702, y + 24, c.tokens["color"]["line"], 2)


def draw(c):
    t = c.tokens["color"]
    c.background(t["bgTop"], t["bgBottom"])
    c.blob(60, 60, 240, "rgba(255,111,165,0.10)")
    c.blob(700, 1250, 300, "rgba(155,123,255,0.09)")

    c.chip(48, 92, "COMPONENTS", "rgba(87,184,255,0.14)", t["skyDeep"], 20, 18, 44)
    c.text("组件与状态", 48, 172, 56, t["ink"], True, "lm")
    c.text("主按钮 112 高 ｜ 点击热区 ≥ 88 ｜ 圆角 40 起", 48, 226, 24, t["inkSub"], False, "lm")

    # 主按钮：渐变 + 10px 硬阴影 + 柔和投影
    section(c, 292, "主按钮", "PRIMARY")
    c.pill(48, 332, 654, 112, "立即开玩",
           "#FF8FB8", "#FF5F9C", t["pinkDeep"],
           text_size=42, shadow=c.tokens["shadow"]["button"])

    # 次级与禁用
    section(c, 500, "次级 / 禁用", "SECONDARY · DISABLED")
    c.rect(48, 540, 318, 100, fill=t["surface"], radius=50,
           stroke=t["pinkSoft"], stroke_w=4, shadow={"blur": 18, "dy": 8, "color": "rgba(59,42,79,0.10)"})
    c.text("好友排行", 207, 590, 32, t["ink"], True, "mm")

    c.rect(384, 540, 318, 100, fill="#EFE6F0", radius=50)
    c.text("广告加载中…", 543, 590, 30, "#B9AAC6", True, "mm")

    # 标签
    section(c, 672, "标签", "CHIP")
    x = 48
    for label, bg, fg in [
        ("最佳 1,280", t["pinkSoft"], t["pinkDeep"]),
        ("连击 ×3", "#FFE7C2", t["mangoDeep"]),
        ("看广告 +5", "#D8F7EC", t["mintDeep"]),
        ("新纪录", "#E3F1FF", t["skyDeep"]),
    ]:
        x += c.chip(x, 712, label, bg, fg, 24, 22, 56) + 14

    # 计分卡
    section(c, 812, "计分卡", "SCORE CARD")
    c.rect(48, 852, 654, 190, fill=t["surface"], radius=40, shadow=c.tokens["shadow"]["card"])
    c.text("本局得分", 84, 902, 26, t["inkSub"], False, "lm")
    c.rect(84, 926, 96, 8, fill=t["pink"], radius=4)
    c.text("1,280", 84, 990, 80, t["ink"], True, "lm")
    c.chip(520, 890, "最佳 2,048", "#FFE7C2", t["mangoDeep"], 22, 20, 48)
    c.text("连击 ×3", 670, 1000, 24, t["pinkDeep"], True, "rm")

    # 安全区
    section(c, 1082, "安全区", "SAFE AREA")
    rows = [
        ("顶部 88", "状态栏 + 胶囊按钮，SPEC-R5.3", t["pink"]),
        ("底部 68", "Home 手势条，避开误触", t["mango"]),
        ("左右 36", "内容边距，宽屏拉伸时保持居中", t["sky"]),
    ]
    y = 1122
    for label, note, colr in rows:
        c.rect(48, y - 10, 8, 24, fill=colr, radius=4)
        c.text(label, 72, y, 26, t["ink"], True, "lm")
        c.text(note, 320, y, 22, t["inkSub"], False, "lm")
        y += 54

    c.text("设计稿只画内容区；刘海/手势区由 viewport.insets 换算", 48, 1300, 20, t["inkSub"], False, "lm")


SHEETS = [{"id": "01-components", "height": 1334, "draw": draw}]
