---
name: aigc-visual-pack
description: "AIGC 视觉成片包：六页图文排版 HTML→PNG 长图（shot.py）、带雨声/掌声/铃声的环境音合成（sound_pad.cjs）、把任意逐帧 RGB 画面 + 音频封装成 1080x1920 动态短片 MP4（render.cjs）。生图、生视频、看图走已接入的 magpie 工具；本 skill 只管排版、本地合成与导出。触发：图文排版、六页图文、动态影像、动态试片、AIGC 短片、封面排版、雨夜氛围、成片导出。"
---

# aigc-visual-pack · AIGC 图文排版 + 本地动态影像

分工：**生图 / 生视频 / 视觉理解 / 联网 → magpie 工具**（本机 Codex 已通过 MCP `magpie` hub 接入：`image` 生图、`vision` 看图、`web-search` 搜索）；**排版、音频合成、逐帧渲染、MP4 导出 → 本 skill 的本地脚本**。全程本地合成，不把素材上传外部。

## 本机环境

- ffmpeg 9.1 在 PATH；Node v22；Python 3.13。
- Edge：`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`（shot.py 自动探测）。
- 工作目录约定：`tmp/work/` 放中间文件（帧、f32 音频、临时图），`outputs/` 或 `output/YYYY-MM-DD/` 放出品。

## 一、图文排版（HTML → 长图 PNG）

1. 复制 `scripts/layout.html` 到任务目录，按主题改 6 张卡片的标题/正文/图/标签（浅色、3 列 6 页、打印友好；主色改 CSS 变量 `--ink` `--bg`）。
2. 截图：

```bash
python C:/Users/Administrator/.codex/skills/aigc-visual-pack/scripts/shot.py \
  --html "outputs/六页图文排版.html" --out "outputs/六页总览.png" --width 1390 --height 2400 --scale 1
```

- 高度不够时把 `--height` 增大（截图是整页高度窗口）；2x 高清传 `--scale 2`。
- 生成图片素材再嵌 HTML 时，先让 magpie 出图保存本地，再用相对路径 `<img src="work/01.png">` 引用。

## 二、环境音合成（雨声 + 掌声 + 铃声，纯代码）

```bash
node C:/Users/Administrator/.codex/skills/aigc-visual-pack/scripts/sound_pad.cjs \
  --out tmp/work/sound.f32 --seconds 8 --seed 82
```

- 输出：48kHz 立体声 Float32LE 裸流（给 render.cjs 的 `--audio` 用，ffmpeg 按 `-f f32le -ar 48000 -ac 2` 读）。
- `--seconds` 任意时长（时间轴按比例缩放）；`--seed` 换随机种子得不同雨/掌声细节；`--no-claps`/`--rain 0` 可关掉对应层。
- 原始配方来自《返场》8 秒试片：雨声底噪随 4.6s 渐入、掌声由密到疏、4.78s 起三声清铃。

## 三、逐帧画面 + 音频 → MP4

自己写渲染脚本（推荐 `work/animate.cjs`：读首帧 RGB24、用代码做雨/雾/灯呼吸/衣摆微动，向 stdout 连续写 RGB24 帧），然后：

```bash
node C:/Users/Administrator/.codex/skills/aigc-visual-pack/scripts/render.cjs \
  --frames-cmd "node work/animate.cjs" --audio tmp/work/sound.f32 \
  --out "outputs/动态试片.mp4" --w 941 --h 1672 --fps 24
```

- `--w/--h` 是帧源尺寸；`--ow/--oh` 默认 1080x1920；`--crf` 默认 15；`--noise` 默认 3（胶片颗粒感，设 0 关闭）；`--volume` 默认 -1.8dB。
- 封装参数固定：bt709 标记、yuv420p、lanczos 缩放、AAC 224k、`+faststart`。
- 无音频：去掉 `--audio`。
- 抽帧验收：`ffmpeg -y -ss 3 -i out.mp4 -frames:v 1 tmp/work/check.jpg` 后用看图工具检查（magpie vision 或 Read）。

## 四、验收清单

- [ ] 首帧即定调（首帧不好看 = 整片不好看），抽 0s / 中段 / 尾段三帧检查
- [ ] 画面无闪烁、无跳变（先 `--crf 18` 低清预览，再 `--crf 15` 出片）
- [ ] 音画同步、结尾无爆音
- [ ] 中文文案无错别字（长图过一遍 `image-proofread`）
- [ ] 交付：MP4 + 长图 PNG + 排版 HTML + 一段发布文案（标题 + 话题标签）

## 真实先例

《返场》雨夜谢幕（2026-12-16，941x1672@24fps，8 秒）：`animate.cjs`（雨的三个纵深层、雾、灯、衣摆）→ `sound.cjs` → `export.cjs` → 1080x1920 MP4 + 六页图文排版 HTML/PNG。本 skill 把这三段参数化沉淀下来。
