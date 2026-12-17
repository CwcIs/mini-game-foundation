"""10 · 首页：标题 / 飞机示意 / 战绩 / 开始对战。"""

import _common as K


def draw(c):
    t = c.tokens["color"]
    c.background(t["bgTop"], t["bgBottom"])
    c.blob(660, 80, 260, "rgba(255,111,165,0.12)")
    c.blob(60, 1240, 300, "rgba(87,184,255,0.10)")
    c.confetti(7, 48, 96, 654, 96, ["#FFC24D", "#FF6FA5", "#3ED6A3", "#57B8FF"], count=10, size_min=6, size_max=10)

    c.chip(48, 156, "单人 · AI 对战", "rgba(255,111,165,0.12)", K.PINK_DEEP, 22, 20, 48)
    c.text("飞机棋", 48, 272, 96, K.INK, True, "lm")
    c.text("10×10 棋盘 · 先击落三架者胜", 48, 348, 28, K.SUB, False, "lm")

    # 飞机示意卡
    c.rect(48, 400, 654, 340, fill=K.SURFACE, radius=40, shadow=c.tokens["shadow"]["card"])
    c.text("你的飞机", 84, 440, 26, K.INK, True, "lm")
    c.text("机身 4 · 机翼 5 · 机尾 3", 666, 440, 22, K.SUB, False, "rm")

    plane = K.plane_cells((0, 2), 0)
    cell = 48
    ox, oy = 279, 462
    hits = {(1, 1), (2, 3)}
    misses = {(0, 4), (3, 0), (3, 4)}
    for x, y in plane["cells"]:
        is_nose = (x, y) == plane["nose"]
        fill = K.PINK if is_nose else K.PINK_SOFT
        c.rect(ox + x * cell + 3, oy + y * cell + 3, cell - 6, cell - 6, fill=fill, radius=12)
    for x, y in hits:
        c.star(ox + x * cell + cell / 2.0, oy + y * cell + cell / 2.0, cell * 0.30, K.MANGO_DEEP, 4, 0.32)
    for x, y in misses:
        c.circle(ox + x * cell + cell / 2.0, oy + y * cell + cell / 2.0, cell * 0.10, "#C9B5C4")

    # 战绩
    x = 48
    for label, bg, fg in [("最佳 03:05", K.PINK_SOFT, K.PINK_DEEP), ("最高命中 38%", "#FFE7C2", K.MANGO_DEEP), ("对局 12 场", "#D8F7EC", "#1F9E74")]:
        x += c.chip(x, 790, label, bg, fg, 24, 24, 56) + 14

    c.pill(48, 892, 654, 112, "开始对战", "#FF8FB8", "#FF5F9C", K.PINK_DEEP, 42, shadow=c.tokens["shadow"]["button"])
    c.rect(48, 1038, 654, 96, fill=K.SURFACE, radius=48, stroke=K.PINK_SOFT, stroke_w=4,
           shadow={"blur": 18, "dy": 8, "color": "rgba(59,42,79,0.10)"})
    c.text("玩法说明", 375, 1086, 32, K.INK, True, "mm")

    c.text("随机布阵 · 每回合点一次 · 命中即换手", 375, 1216, 24, K.SUB, False, "mm")


SHEETS = [{"id": "10-home", "height": 1334, "draw": draw}]
