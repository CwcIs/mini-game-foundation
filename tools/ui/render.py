#!/usr/bin/env python
"""把 docs/<版本>/ui/src/*.py 里的设计稿渲染成 PNG。

用法：
    python tools/ui/render.py                 # 渲染最新版本目录
    python tools/ui/render.py --ver v0.1.0    # 指定版本
    python tools/ui/render.py --only 00       # 只渲染 id 前缀命中的
    python tools/ui/render.py --list          # 只列出版本与设计稿，不渲染

每个设计稿模块暴露：
    SHEETS = [{"id": "00-design-system", "height": 1334, "draw": fn}]
fn(canvas) 用设计坐标（750×1334）作画，输出按 tokens.meta.design.scale 放大。
"""

import argparse
import importlib.util
import json
import os
import re
import sys

sys.dont_write_bytecode = True  # 不在 docs/ 下留 __pycache__

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

from kit import Canvas  # noqa: E402

VERSION_RE = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")


def version_dirs():
    docs = os.path.join(ROOT, "docs")
    found = []
    for name in os.listdir(docs) if os.path.isdir(docs) else []:
        if VERSION_RE.match(name) and os.path.isdir(os.path.join(docs, name, "ui", "src")):
            found.append(name)
    return sorted(found, key=lambda v: tuple(int(x) for x in VERSION_RE.match(v).groups()))


def load_module(path):
    name = "ui_sheet_%s" % re.sub(r"\W", "_", os.path.splitext(os.path.basename(path))[0])
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ver", default=None)
    parser.add_argument("--only", default=None)
    parser.add_argument("--list", action="store_true")
    args = parser.parse_args()

    versions = version_dirs()
    if not versions:
        raise SystemExit("docs/ 下没有 vX.Y.Z/ui/src 版本目录")
    version = args.ver or versions[-1]
    if version not in versions:
        raise SystemExit("未知版本 %s（可选：%s）" % (version, ", ".join(versions)))

    base = os.path.join(ROOT, "docs", version)
    with open(os.path.join(base, "tokens.json"), "r", encoding="utf-8-sig") as fh:
        tokens = json.load(fh)
    src = os.path.join(base, "ui", "src")
    out_dir = os.path.join(base, "ui")
    if src not in sys.path:
        sys.path.insert(0, src)

    files = sorted(f for f in os.listdir(src) if f.endswith(".py") and not f.startswith("_"))
    if args.list:
        for name in files:
            module = load_module(os.path.join(src, name))
            for sheet in getattr(module, "SHEETS", []):
                print("%s/%s  ->  %s.png" % (version, name, sheet["id"]))
        return

    count = 0
    for name in files:
        module = load_module(os.path.join(src, name))
        for sheet in getattr(module, "SHEETS", []):
            if args.only and not sheet["id"].startswith(args.only):
                continue
            canvas = Canvas(tokens, height=sheet.get("height"))
            sheet["draw"](canvas)
            path = os.path.join(out_dir, sheet["id"] + ".png")
            canvas.save(path)
            width_px, height_px = int(canvas.w * canvas.scale), int(canvas.h * canvas.scale)
            print("[ui] %s  %dx%d  %s" % (sheet["id"], width_px, height_px, os.path.relpath(path, ROOT)))
            count += 1
    print("[ui] 完成 %d 张（版本 %s）" % (count, version))


if __name__ == "__main__":
    main()
