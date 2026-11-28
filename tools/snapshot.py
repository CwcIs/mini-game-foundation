#!/usr/bin/env python
"""把 tools/snapshot.mjs 录制的绘制指令重放成 PNG，用于版面校验。

用法：
    python tools/snapshot.py [ops.json] [out.png]
"""

import json
import os
import re
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ops_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "dist", "snapshot-ops.json")
out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "dist", "snapshot.png")

FONT_CANDIDATES = [
    (r"C:\Windows\Fonts\msyhbd.ttc", 1),
    (r"C:\Windows\Fonts\msyh.ttc", 0),
    (r"C:\Windows\Fonts\simhei.ttf", 0),
]


def load_font(size, bold):
    for path, index in FONT_CANDIDATES:
        if not os.path.exists(path):
            continue
        if bold and "msyhbd" not in path and "simhei" not in path:
            continue
        try:
            return ImageFont.truetype(path, max(int(size), 8), index=index)
        except Exception:
            continue
    return ImageFont.load_default()


def parse_color(value, base):
    """把 CSS 颜色转成 RGB；带 alpha 的按 base 近似混合（够版面校验用）。"""
    if not value or value == "transparent":
        return None
    text = value.strip()
    m = re.match(r"^rgba?\(([^)]+)\)$", text)
    if m:
        parts = [p.strip() for p in m.group(1).split(",")]
        r, g, b = (int(float(parts[i])) for i in range(3))
        a = float(parts[3]) if len(parts) > 3 else 1.0
        return (
            int(r * a + base[0] * (1 - a)),
            int(g * a + base[1] * (1 - a)),
            int(b * a + base[2] * (1 - a)),
        )
    m = re.match(r"^#([0-9a-fA-F]{6})$", text)
    if m:
        hexv = m.group(1)
        return (int(hexv[0:2], 16), int(hexv[2:4], 16), int(hexv[4:6], 16))
    m = re.match(r"^#([0-9a-fA-F]{3})$", text)
    if m:
        hexv = m.group(1)
        return (int(hexv[0] * 2, 16), int(hexv[1] * 2, 16), int(hexv[2] * 2, 16))
    return None


def main():
    with open(ops_path, "r", encoding="utf-8") as fh:
        doc = json.load(fh)

    width, height = doc["width"], doc["height"]
    bg = parse_color(doc.get("background", "#000000"), (0, 0, 0)) or (0, 0, 0)
    image = Image.new("RGB", (width, height), bg)
    draw = ImageDraw.Draw(image)

    for op in doc["ops"]:
        tf = op.get("tf") or {"k": 1, "tx": 0, "ty": 0}
        k = tf.get("k", 1) or 1
        tx, ty = tf.get("tx", 0), tf.get("ty", 0)
        color = parse_color(op.get("color"), bg)

        if op["op"] == "rect":
            if color is None:
                continue
            x, y = op["x"] * k + tx, op["y"] * k + ty
            draw.rectangle([x, y, x + op["w"] * k, y + op["h"] * k], fill=color)
            continue

        if op["op"] == "text":
            size = 16
            m = re.search(r"([\d.]+)px", op.get("font", ""))
            if m:
                size = float(m.group(1))
            bold = "bold" in op.get("font", "")
            font = load_font(size * k, bold)
            anchor = {"left": "lm", "center": "mm", "right": "rm"}.get(op.get("align", "left"), "lm")
            draw.text((op["x"] * k + tx, op["y"] * k + ty), op["text"], font=font, fill=color or (255, 255, 255), anchor=anchor)
            continue

        # path 绘制：多边形近似（arcTo 用角点近似，视觉足够）
        points, circles = [], []
        for cmd in op.get("path", []):
            kind = cmd[0]
            if kind in ("M", "L"):
                points.append((cmd[1] * k + tx, cmd[2] * k + ty))
            elif kind == "C":
                points.append((cmd[1] * k + tx, cmd[2] * k + ty))
            elif kind == "A":
                circles.append((cmd[1] * k + tx, cmd[2] * k + ty, cmd[3] * k))
            elif kind == "Z":
                if points:
                    points.append(points[0])

        if op["op"] == "fill":
            if color is None:
                continue
            if len(points) >= 3:
                draw.polygon(points, fill=color)
            for cx, cy, r in circles:
                draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)
        else:
            stroke_color = color or (255, 255, 255)
            line_width = max(1, int(round(op.get("width", 1) * k)))
            if len(points) >= 2:
                draw.line(points, fill=stroke_color, width=line_width, joint="curve")
            for cx, cy, r in circles:
                draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=stroke_color, width=line_width)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    image.save(out_path)
    print(f"[snapshot] {out_path} ({width}x{height}, {len(doc['ops'])} ops)")


if __name__ == "__main__":
    main()
