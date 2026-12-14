"""00 · 设计系统总览：色彩 / 字阶 / 圆角 / 阴影。

设计坐标 750×1460，输出 2x。所有数值来自 docs/v0.1.0/tokens.json，改 token 重跑即可。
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
    c.blob(672, 40, 280, "rgba(255,111,165,0.10)")
    c.blob(40, 1400, 320, "rgba(87,184,255,0.09)")
    c.sparkle(646, 150, 26, "#FFC24D")
    c.sparkle(690, 206, 14, "#FF6FA5")

    c.chip(48, 92, "DESIGN SYSTEM", "rgba(255,111,165,0.12)", t["pinkDeep"], 20, 18, 44)
    c.text("糖果风 · 设计系统", 48, 172, 56, t["ink"], True, "lm")
    c.text("v0.1.0 ｜ 设计坐标 750×1334 ｜ 2x 输出 ｜ 2026-11-28", 48, 226, 24, t["inkSub"], False, "lm")

    # ---------- 色彩 ----------
    section(c, 292, "色彩", "COLOR")
    swatches = [
        ("糖果粉", t["pink"], "#FF6FA5"),
        ("芒果黄", t["mango"], "#FFC24D"),
        ("薄荷绿", t["mint"], "#3ED6A3"),
        ("天空蓝", t["sky"], "#57B8FF"),
        ("葡萄紫", t["grape"], "#9B7BFF"),
        ("墨紫", t["ink"], "#3B2A4F"),
        ("灰紫", t["inkSub"], "#7A688E"),
        ("纸白", t["surface"], "#FFFFFF"),
    ]
    for i, (name, value, hexv) in enumerate(swatches):
        x = 48 + (i % 4) * 168
        y = 332 + (i // 4) * 168
        c.rect(x, y, 150, 96, fill=value, radius=24, shadow={"blur": 16, "dy": 8, "color": "rgba(59,42,79,0.14)"})
        c.text(name, x, y + 116, 22, t["ink"], True, "lm")
        c.text(hexv, x, y + 146, 18, t["inkSub"], False, "lm")

    # ---------- 字阶 ----------
    section(c, 700, "字阶", "TYPE")
    rows = [
        ("开始游戏", 64, True, t["ink"], "64 · 标题"),
        ("本局得分 1,280", 48, True, t["ink"], "48 · 次级"),
        ("点击开始，蹦出你的最高分", 32, False, t["inkSub"], "32 · 正文"),
        ("辅助说明 24px", 24, False, t["inkSub"], "24 · 辅助"),
    ]
    y = 744
    for label, size, bold, colr, tag in rows:
        c.text(label, 48, y, size, colr, bold, "lm")
        c.text(tag, 702, y, 20, t["inkSub"], False, "rm")
        y += 84 if size >= 48 else 52

    # ---------- 圆角 ----------
    section(c, 1012, "圆角", "RADIUS")
    radii = [("16 sm", 16, t["pinkSoft"]), ("28 md", 28, "#FFE7C2"), ("40 lg", 40, "#D8F7EC"), ("56 xl", 56, "#E3F1FF")]
    for i, (label, radius, fill) in enumerate(radii):
        x = 48 + i * 168
        c.rect(x, 1052, 150, 88, fill=fill, radius=radius, shadow={"blur": 14, "dy": 6, "color": "rgba(59,42,79,0.10)"})
        c.text(label, x + 75, 1162, 22, t["ink"], True, "mm")

    # ---------- 阴影 ----------
    section(c, 1202, "阴影", "SHADOW")
    c.rect(48, 1242, 654, 96, fill=t["surface"], radius=32, shadow=c.tokens["shadow"]["card"])
    c.text("卡片 · blur 30 / dy 14 / 粉 14%", 78, 1290, 26, t["ink"], True, "lm")
    c.text("宽 654", 672, 1290, 22, t["inkSub"], False, "rm")

    c.text("SPEC-R5.1 设计分辨率 750×1334 · 仅系统字体 · 8pt 栅格", 375, 1410, 22, t["inkSub"], False, "mm")


SHEETS = [{"id": "00-design-system", "height": 1470, "draw": draw}]
