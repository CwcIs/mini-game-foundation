"""30 · 结算：胜负、数据、再来一局 / 分享 / 返回。"""

import _common as K

STATS = [
    ("用时", "02:41"),
    ("开火", "37 次"),
    ("命中率", "32%"),
    ("损失", "1 架"),
]


def draw(c):
    t = c.tokens["color"]
    c.background(t["bgTop"], t["bgBottom"])
    c.blob(640, 60, 260, "rgba(255,111,165,0.12)")
    c.blob(80, 1280, 300, "rgba(87,184,255,0.09)")
    c.confetti(3, 40, 120, 670, 180, ["#FFC24D", "#FF6FA5", "#3ED6A3", "#57B8FF", "#9B7BFF"], count=18, size_min=6, size_max=12)

    label = "第 13 局 · AI 普通"
    w = c.text_width(label, 22) + 40
    c.chip(375 - w / 2.0, 150, label, "rgba(255,111,165,0.12)", K.PINK_DEEP, 22, 22, 46)

    c.star(212, 236, 20, K.MANGO, 4, 0.30)
    c.star(548, 226, 14, K.PINK, 4, 0.30)
    c.text("胜利", 375, 262, 96, K.INK, True, "mm")
    c.text("你击落了全部 3 架敌机", 375, 340, 28, K.SUB, False, "mm")

    # 数据卡
    c.rect(48, 400, 654, 270, fill=K.SURFACE, radius=40, shadow=c.tokens["shadow"]["card"])
    for i, (name, value) in enumerate(STATS):
        col = i % 2
        row = i // 2
        x = 88 + col * 300
        y = 444 + row * 108
        c.text(name, x, y, 22, K.SUB, False, "lm")
        c.text(value, x, y + 46, 44, K.INK, True, "lm")

    c.chip(375 - (c.text_width("新纪录 · 用时 02:41", 22) + 44) / 2.0, 700, "新纪录 · 用时 02:41", "#FFE7C2", K.MANGO_DEEP, 22, 22, 48)

    c.pill(48, 772, 654, 112, "再来一局", "#FF8FB8", "#FF5F9C", K.PINK_DEEP, 42, shadow=c.tokens["shadow"]["button"])
    c.rect(48, 912, 654, 100, fill=K.SURFACE, radius=50, stroke=K.PINK_SOFT, stroke_w=4,
           shadow={"blur": 18, "dy": 8, "color": "rgba(59,42,79,0.10)"})
    c.text("分享战绩", 375, 962, 32, K.INK, True, "mm")
    c.text("返回首页", 375, 1062, 28, K.SUB, False, "mm")

    c.text("再来一局会重新随机布阵 · 战绩与最佳用时已存本地", 375, 1216, 22, K.SUB, False, "mm")


SHEETS = [{"id": "30-result", "height": 1334, "draw": draw}]
