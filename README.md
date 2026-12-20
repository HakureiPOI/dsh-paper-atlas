# Paper Atlas 论文伴读

在 DeepSeek Harness（DSH）Web 会话右侧读论文。可以对照 PDF 核实公式，带着原文追问，把批注和讨论保存为 Markdown 或离线 HTML。

**1.0.1-rc.1 本地候选版** · [Windows 桌面客户端安装](docs/install.md#在-windows-桌面客户端试用候选版) · [更新记录](CHANGELOG.md)

候选版内置 PDF 引擎，未安装 Poppler 也能直接读本地 PDF。专注和沉浸模式会为 Windows 标题栏留出空间。退出按钮被挡时，先点阅读区，按 Esc 逐层退出。

## 在 DSH 里安装和更新

以下索引和[正式发布页](https://github.com/HakureiPOI/dsh-paper-atlas/releases/tag/v1.0.0)提供 **1.0.0 正式版**，该版阅读 PDF 和 arXiv 仍需要 Poppler。自建 Web 服务请先[检查主机环境](docs/install.md#在运行-dsh-的主机检查环境)。已有旧版请先[备份](docs/data.md#备份与恢复)。

1. 在「插件 → 实验性插件」启用「自定义插件索引」。
2. 打开「发现 → 添加索引源」，填入下方地址。已经添加过的用户直接刷新。
3. 在「Paper Atlas 论文伴读」卡片点「安装」或「更新」，核对版本和仓库再确认。

```text
https://raw.githubusercontent.com/HakureiPOI/dsh-paper-atlas/main/index.json
```

原来从 Git 分支、源码或本地包安装的用户，请看[切换安装来源](docs/install.md#切换到插件索引)。离线用户可从发布页下载 `Paper-Atlas-1.0.0.zip`，解压后打开 `index.html`，按[本地安装说明](docs/install.md#安装本地包)操作。

## 五分钟上手

1. 以工作区所有者身份打开一个 Web 会话，点顶部「伴读」。选择「本地 PDF」，导入[两页降雨样稿](scripts/fixture/technical.pdf)。点「＋ 补充 HTML 或 LaTeX」，选[配套 HTML](scripts/fixture/technical-source.html)，再点「开始伴读」。
2. 点「对照 → 专注」，用放大镜搜索 `87 mm`，按 Enter。第 2 页表格中，North 站的最大值应为 87 mm。
3. 关闭搜索，点表格里的 `87 mm`，展开「对照 PDF 原图」核实。点「摘录」。核对笔记里的表头、站名和数值，写下自己的理解，点「保存笔记」。
4. 在「笔记 → 保存副本」点「预览 Markdown」。看过内容后点「下载此版本」。想保留可搜索的正文和图表，可预览并下载 HTML。

没有样稿时，可直接导入自己的 PDF，或选择「粘贴正文」，首行写标题，下方粘贴一段文字。点「开始伴读」，选中一句话后点「摘录」，保存笔记并按第 4 步下载。

这条路径无需模型。文件与笔记以明文保存在 DSH 主机。**追问会写入主对话草稿，发送前请检查。** 翻译、生成导读和模型整理另行确认，可能产生费用。关闭侧栏后，已开启的记录和任务仍可继续。

![专注阅读时，对照 PDF 原版和双语正文](examples/reading.png)

## 按任务查阅

| 我想做什么 | 从哪里开始 |
| --- | --- |
| 检查环境、从旧版迁移、临时试用或卸载 | [安装与迁移](docs/install.md) |
| 导入论文、搜原文、固定图表、用快捷键 | [阅读与定位](docs/reading.md) · [补充源文件](docs/structured-source.md) · [版面纠错](docs/layout-editor.md) |
| 带出处提问、核对讲解或做自测 | [追问与讲解](docs/discussion.md) |
| 只译一章、续译或统一术语 | [翻译与术语](docs/translation.md) |
| 划词、记笔记、只分享自己的内容 | [笔记与分享](docs/notes.md) |
| 确认发送范围、停止任务、备份资料 | [模型费用、隐私与备份](docs/data.md) |
| 解决导入、翻译或存储问题 | [故障排查](docs/troubleshooting.md) |
| 运行验收脚本、查看版本变化 | [维护与验收](docs/maintenance.md) · [更新记录](CHANGELOG.md) |

文档和示例链接适用于同版本源码或离线手册。单独的插件安装包只包含运行文件、说明首页和第三方声明。
