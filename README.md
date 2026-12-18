# PDF Text Style

[![Zotero 中文社区 · 已收录](https://zotero-chinese.com/badges/listed.svg)](https://zotero-chinese.com/plugins/Running-Turtle1/zotero-pdf-text-style)
[![GitHub downloads for the latest release](https://img.shields.io/github/downloads/Running-Turtle1/zotero-pdf-text-style/latest/total)](https://github.com/Running-Turtle1/zotero-pdf-text-style/releases/latest)

**Keep your PDF text color and font size when you switch papers or restart Zotero.**

[Download the plugin](https://github.com/Running-Turtle1/zotero-pdf-text-style/releases/latest) · [中文说明](#中文说明) · [Report an issue](https://github.com/Running-Turtle1/zotero-pdf-text-style/issues) · [CC0 1.0](LICENSE)

Choose blue and size 8 with **Add Text** in one paper. Open a second paper and start typing. The new text uses blue and size 8. Change only the size to 12 and the next annotation stays blue.

## Install

1. Download the **.xpi** asset from the [latest release](https://github.com/Running-Turtle1/zotero-pdf-text-style/releases/latest).
2. In **Zotero Desktop 10.0.x**, open **Tools → Plugins**.
3. Drag the file into the Plugins window or use the gear menu → **Install Plugin From File**.

The plugin works in the built-in PDF reader. The settings pane is in Chinese. Last-used mode is enabled on installation. A new installation starts with red text at size 10.

## How it works

Open **Settings → PDF 文字样式** to choose a mode.

| Mode | Behavior |
| --- | --- |
| 记住上次使用 · Remember last | New text annotations inherit the color and size you chose in the Add Text toolbar. If you change a single text box through its context menu, only the property you changed becomes the new default. |
| 固定默认样式 · Fixed defaults | Set a preferred color and size in Settings. A toolbar change stays local to that PDF until you reopen it. |

Selecting an old text box leaves your defaults alone. Highlights, ink, notes, and existing annotations keep their own styles. The plugin does not change the original PDF or batch-edit annotations.

**Upgrading from a local build** — Install the public XPI once to enable release updates. The plugin ID and saved preferences are retained. If you use Zotero Text Defaults, disable it before installing so only one plugin sets the initial font size.

## 中文说明

在一篇论文中用「添加文字」选择蓝色、8 号，换到另一篇论文后，新输入的文字会沿用蓝色、8 号。只把字号调到 12 时，颜色仍是蓝色。重启 Zotero 后也会保留这组设置。

1. 从 [最新发行版](https://github.com/Running-Turtle1/zotero-pdf-text-style/releases/latest) 的 **Assets** 下载 **.xpi** 文件。
2. 打开 Zotero 10.0.x 桌面版的「工具 → 插件」，把安装包拖入窗口。
3. 打开 PDF，使用「添加文字」工具调整颜色和字号。默认开启记忆功能。

在「设置 → PDF 文字样式」中可以切换模式。

| 模式 | 行为 |
| --- | --- |
| 记住上次使用 | 在工具栏调整颜色、字号，或右键单个文字框修改样式，后续新增文字会继承改动。只改颜色时保留原有默认字号。 |
| 固定默认样式 | 每次打开 PDF 时使用指定的颜色和字号。在当前论文中临时调整，重新打开后恢复固定值。 |

首次安装默认为红色、10 号。仅选中旧批注不会改变默认值。批量修改多个文字框不会触发记忆。高亮、手写、笔记和 PDF 原文不受影响。

从本地测试版升级时，请手动安装一次公开版，原设置会保留。若同时安装了 Zotero Text Defaults，建议先停用它，以免两个插件同时设置字号。

## Privacy and compatibility

The plugin stores the mode, color, and size locally in Zotero preferences. Preferences stay on this device. It samples the PDF text tool every 250 ms and checks style changes from a single text box menu after Zotero applies them. Let the slider finish updating before closing the tab.

There is no telemetry or external service dependency. Zotero can check for plugin updates through GitHub Releases. The plugin uses internal reader APIs that may change in later Zotero versions. [Testing and troubleshooting](TESTING.md) covers the supported behavior.

## Build and test

Python 3.9+ and Node.js 18+ are sufficient. No dependency installation is needed.

```sh
node --test tests/style.test.cjs
python3 build.py
```

The build writes the installable XPI and its update manifest to `dist/`. Fork maintainers should change the plugin ID, preferences prefix and release URLs before distributing an independent build.

## Credits

Based on [Zotero Text Defaults v1.1.1](https://github.com/RuochenProGH/Zotero-Text-Defaults) by RuochenProGH. This independent project adds color selection, last-used style memory and a fixed-default mode. See [credits](CREDITS.txt) and [CC0 1.0](LICENSE).
