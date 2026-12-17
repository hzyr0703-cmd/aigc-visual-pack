# aigc-visual-pack

> AIGC 视觉成片包：六页图文排版 HTML→PNG 长图、带雨声/掌声/铃声的环境音合成、把任意逐帧 RGB 画面 + 音频封装成 1080x1920 动态短片 MP4。

分工：**生图 / 生视频 / 视觉理解 / 联网**交给已接入的 magpie 工具；**排版、音频合成、逐帧渲染、MP4 导出**由本 skill 的本地脚本完成。全程本地合成，不把素材上传外部。

## 触发场景

图文排版、六页图文、动态影像、动态试片、AIGC 短片、封面排版、雨夜氛围、成片导出。

## 目录

| 路径 | 内容 |
|---|---|
| `SKILL.md` | 三条产线：图文排版、环境音合成、逐帧渲染封装，以及验收清单 |
| `scripts/layout.html` | 浅色、3 列 6 页、打印友好的图文版式骨架（主色改 CSS 变量 `--ink` `--bg`） |
| `scripts/shot.py` | 用本机 Edge 无头截整页长图（`--width` `--height` `--scale`） |
| `scripts/sound_pad.cjs` | 雨声 / 掌声 / 铃声环境音合成，输出 48kHz 立体声 Float32LE 裸流 |
| `scripts/render.cjs` | 逐帧 RGB24 画面 + 音频 → MP4（bt709 / yuv420p / lanczos / AAC / faststart） |

## 依赖

ffmpeg、Node.js、Python 3、Microsoft Edge（`shot.py` 自动探测）。

## 输出约定

中间产物放 `tmp/work/`，成品放 `outputs/` 或 `output/YYYY-MM-DD/`（已 gitignore）。
