#!/usr/bin/env python
"""把 tools/snapshot.mjs 录制的一帧重放成 PNG，供离线版面校验。

    python tools/snapshot.py [ops.json] [out.png]

依赖 Pillow。以 2 倍采样平滑图形。系统字体度量与真机可能略有差异。
"""

import json
import math
import os
import re
import sys
from functools import lru_cache

from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ops_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "dist", "snapshot-ops.json")
out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "dist", "snapshot.png")
SAMPLE = 2


@lru_cache(maxsize=64)
def load_font(size, bold):
    candidates = [
        r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
        "/System/Library/Fonts/PingFang.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-%s.ttc" % ("Bold" if bold else "Regular"),
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, max(size, 8))
        except OSError:
            continue
    return ImageFont.load_default()


def color(value):
    if not value or value == "transparent":
        return (0, 0, 0, 0)
    if value.startswith("rgb"):
        parts = [float(p) for p in value[value.index("(") + 1:-1].split(",")]
        return tuple(round(c) for c in parts[:3]) + (round(255 * parts[3]) if len(parts) > 3 else 255,)
    return ImageColor.getcolor(value, "RGBA")


def gradient(spec, size, x, y, k):
    """沿渐变轴投影一条色带，轴外两侧分别延续首、尾色。"""
    stops = sorted([(at, color(c)) for at, c in spec.get("stops", [])], key=lambda s: s[0])
    if not stops:
        return Image.new("RGBA", size)
    x0, y0 = spec["x0"] * k - x, spec["y0"] * k - y
    dx, dy = (spec["x1"] - spec["x0"]) * k, (spec["y1"] - spec["y0"]) * k
    length = math.hypot(dx, dy) or 1
    dx, dy = dx / length, dy / length
    w, h = size
    offset = min(0, w * dx) + min(0, h * dy)
    span = math.ceil(abs(w * dx) + abs(h * dy)) + 1
    pixels = []
    j = 0
    for i in range(span):
        t = (i + offset - x0 * dx - y0 * dy) / length
        while j < len(stops) and stops[j][0] <= t:
            j += 1
        if j == 0 or j == len(stops):
            pixels.append(stops[0 if j == 0 else -1][1])
        else:
            a, start = stops[j - 1]
            b, end = stops[j]
            pixels.append(tuple(round(s + (e - s) * (t - a) / (b - a)) for s, e in zip(start, end)))
    strip = Image.new("RGBA", (span, 1))
    strip.putdata(pixels)
    return strip.transform(size, Image.Transform.AFFINE, (dx, dy, -offset, 0, 0, 0))


def arc(x, y, radius, start=0, end=math.tau, reverse=False):
    delta = end - start
    if abs(delta) >= math.tau:
        delta = -math.tau if reverse else math.tau
    elif reverse and delta > 0:
        delta -= math.tau
    elif not reverse and delta < 0:
        delta += math.tau
    steps = max(3, math.ceil(abs(delta) * math.sqrt(radius * 2)))
    for i in range(steps + 1):
        a = start + delta * i / steps
        yield x + math.cos(a) * radius, y + math.sin(a) * radius


def paths(op):
    if op["op"] == "rect":
        x, y, w, h = (op[key] for key in ("x", "y", "w", "h"))
        return [[(x, y), (x + w, y), (x + w, y + h), (x, y + h)]]
    points = []
    result = [points]
    for kind, *args in op["path"]:
        if kind == "M" and points:
            points = []
            result.append(points)
        if kind in ("M", "L"):
            points.append(tuple(args))
        elif kind == "Z" and points:
            points.append(points[0])
        elif kind == "A":
            points.extend(arc(*args))
        elif kind == "C" and len(args) == 5 and points:
            # draw.pathRoundRect 的 arcTo 都是直角圆弧。旧格式缺半径时沿用折线。
            x, y, x2, y2, r = args
            x0, y0 = points[-1]
            a = math.atan2(y0 - y, x0 - x)
            b = math.atan2(y2 - y, x2 - x)
            cx = x + r * (math.cos(a) + math.cos(b))
            cy = y + r * (math.sin(a) + math.sin(b))
            points.extend(arc(cx, cy, r, b + math.pi, a + math.pi, math.sin(a - b) < 0))
        elif kind == "C":
            points.append(tuple(args[:2]))
        elif kind == "Q" and points:
            x0, y0 = points[-1]
            x1, y1, x2, y2 = args
            for i in range(1, 25):
                t, u = i / 24, 1 - i / 24
                points.append((x0*u*u + 2*x1*u*t + x2*t*t, y0*u*u + 2*y1*u*t + y2*t*t))
    return [p for p in result if len(p) > 1]


def shape_mask(op, k):
    groups = paths(op)
    if not groups:
        return Image.new("L", (1, 1)), 0, 0
    width = max(1, round(op.get("width", 1) * k))
    xs, ys = zip(*(point for group in groups for point in group))
    x, y = math.floor(min(xs) * k) - width, math.floor(min(ys) * k) - width
    size = (math.ceil(max(xs) * k) - x + width + 1, math.ceil(max(ys) * k) - y + width + 1)
    mask = Image.new("L", size)
    draw = ImageDraw.Draw(mask)
    for group in groups:
        points = [(round(px * k) - x, round(py * k) - y) for px, py in group]
        if op["op"] == "stroke":
            draw.line(points, fill=255, width=width, joint="curve")
            if op.get("cap") == "round":
                r = width / 2
                for a, b in (points[0], points[-1]):
                    draw.ellipse((a-r, b-r, a+r, b+r), fill=255)
        else:
            draw.polygon(points, fill=255)
    return mask, x, y


def text_mask(op, k):
    style = op.get("font", "")
    size = re.search(r"([\d.]+)px", style)
    font = load_font(round((float(size[1]) if size else 16) * k), "bold" in style)
    align = {"center": "m", "right": "r"}.get(op.get("align"), "l")
    base = {"top": "t", "bottom": "b", "alphabetic": "s"}.get(op.get("baseline"), "m")
    stroke = round(op.get("width", 0) * k / 2)
    opts = dict(font=font, anchor=align + base, stroke_width=stroke)
    text = op["text"]
    left, top, right, bottom = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), text, **opts)
    mask = Image.new("L", (max(1, right-left), max(1, bottom-top)))
    ImageDraw.Draw(mask).text((-left, -top), text, fill=0 if stroke else 255, stroke_fill=255, **opts)
    return mask, op["x"] * k + left, op["y"] * k + top


def layer_for(op, k):
    if op["op"] == "image":
        file = os.path.realpath(os.path.join(ROOT, op["src"]))
        if not file.startswith(os.path.join(ROOT, "assets", "")) or not file.lower().endswith((".png", ".jpg")):
            raise ValueError("仅支持项目内 PNG 和 JPG 文件")
        with Image.open(file) as source:
            layer = source.convert("RGBA")
        if op.get("crop"):
            x, y, w, h = op["crop"]
            layer = layer.crop((x, y, x+w, y+h))
        size = (max(1, round(op["w"] * k)), max(1, round(op["h"] * k)))
        return layer.resize(size, Image.Resampling.LANCZOS), op["x"] * k, op["y"] * k

    mask, x, y = text_mask(op, k) if op["op"] == "text" else shape_mask(op, k)
    paint = op["color"]
    if isinstance(paint, dict):
        layer = gradient(paint, mask.size, x, y, k)
    else:
        layer = Image.new("RGBA", mask.size, color(paint))
    layer.putalpha(ImageChops.multiply(layer.getchannel("A"), mask))
    return layer, x, y


def replay(image, op):
    tf = op.get("tf", {})
    a, b = tf.get("k", 1), tf.get("b", 0)
    c, d = tf.get("c", 0), tf.get("d", a)
    k = math.hypot(a, b)
    if not k or not op.get("alpha", 1):
        return
    layer, x, y = layer_for(op, k * SAMPLE)
    if b or c or a != d or a < 0:
        # 局部图层按画布当前矩阵映射，先算包围盒，再给 Pillow 提供反向采样矩阵。
        a, b, c, d = a/k, b/k, c/k, d/k
        det = a*d - b*c
        if not det:
            return
        xs, ys = zip(*[(a*u + c*v, b*u + d*v) for u in (0, layer.width) for v in (0, layer.height)])
        left, top = min(xs), min(ys)
        size = math.ceil(max(xs)-left), math.ceil(max(ys)-top)
        inverse = (d, -c, d*left-c*top, -b, a, a*top-b*left)
        layer = layer.transform(size, Image.Transform.AFFINE, tuple(n/det for n in inverse), Image.Resampling.BICUBIC)
        x, y = a*x + c*y + left, b*x + d*y + top
    point = round(x + tf.get("tx", 0) * SAMPLE), round(y + tf.get("ty", 0) * SAMPLE)
    mask = layer.getchannel("A")
    if op.get("alpha", 1) != 1:
        mask = mask.point(lambda v: v * op["alpha"])
    image.paste(layer, point, mask)


def main():
    with open(ops_path, "r", encoding="utf-8") as fh:
        doc = json.load(fh)
    width, height = doc["width"], doc["height"]
    image = Image.new("RGB", (width * SAMPLE, height * SAMPLE), color(doc.get("background"))[:3])
    for op in doc["ops"]:
        replay(image, op)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    image.resize((width, height), Image.Resampling.LANCZOS).save(out_path)
    print(f"[snapshot] {out_path} ({width}x{height}, {len(doc['ops'])} ops)")


if __name__ == "__main__":
    main()
