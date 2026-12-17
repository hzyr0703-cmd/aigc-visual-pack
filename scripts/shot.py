#!/usr/bin/env python3
"""shot.py - 用无头 Edge/Chrome 把本地 HTML 截成 PNG 长图。

用法:
  python shot.py --html "outputs/六页图文排版.html" --out "outputs/六页总览.png" --width 1390 --height 2400
  python shot.py --html a.html --out a.png --scale 2
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.parse import quote

CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
]


def find_browser():
    for p in CANDIDATES:
        if os.path.isfile(p):
            return p
    for name in ("msedge", "chrome", "chromium"):
        p = shutil.which(name)
        if p:
            return p
    raise SystemExit("找不到 Edge/Chrome")


def main():
    ap = argparse.ArgumentParser(description="HTML 截图 PNG")
    ap.add_argument("--html", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=1390)
    ap.add_argument("--height", type=int, default=2400)
    ap.add_argument("--scale", type=float, default=1.0)
    ap.add_argument("--wait", type=int, default=2000, help="虚拟时间预算(ms)")
    args = ap.parse_args()

    html = os.path.abspath(args.html)
    if not os.path.isfile(html):
        raise SystemExit(f"HTML 不存在: {html}")
    out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    browser = find_browser()
    profile = tempfile.mkdtemp(prefix="shot_profile_")
    url = "file:///" + quote(html.replace("\\", "/"), safe="/:")
    cmd = [
        browser, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
        "--disable-extensions", "--disable-background-networking",
        f"--user-data-dir={profile}",
        f"--force-device-scale-factor={args.scale}",
        f"--window-size={args.width},{args.height}",
        f"--virtual-time-budget={args.wait}",
        f"--screenshot={out}",
        url,
    ]
    print(f"[{os.path.basename(browser)}] {args.width}x{args.height} @{args.scale}x -> {out}")
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    # 浏览器可能把 png 写出去但返回非 0；等最多 8 秒确认文件落盘
    for _ in range(16):
        if os.path.isfile(out) and os.path.getsize(out) > 0:
            break
        time.sleep(0.5)
    shutil.rmtree(profile, ignore_errors=True)
    if not (os.path.isfile(out) and os.path.getsize(out) > 0):
        print((r.stderr or "")[-800:], file=sys.stderr)
        raise SystemExit("截图失败：未生成 PNG（检查 HTML 路径与 --height 是否足够）")
    print(f"完成: {out} ({os.path.getsize(out)/1024:.0f} KB)")
    if args.height >= 2390:
        print("提示: 若页面内容很长，--height 不够会被截断，适当增大再截。")


if __name__ == "__main__":
    main()
