# 源码维护与正式发布

以下命令在同版本源码仓库根目录运行。安装包只供加载插件，文档、测试脚本、示例和样稿均保留在源码树中。先按[环境说明](install.md)检查本机工具，使用临时会话和仓库样稿，避免读取日常配置或发送真实论文。

## 运行检查

| 命令 | 前提与验收重点 |
| --- | --- |
| `npm run check` | Node.js 语法检查和单元测试，含本地 PDF 样稿 |
| `npm run test:upgrade` | 本地 Git 历史须有 0.9.0 发布提交，需 Node.js、npm、tar。用 0.9.0 写入临时数据，再由当前源码读取、修改并重开。无需联网或真实模型 |
| `npm run check:package` | 自动执行 `npm pack --ignore-scripts` 并检查包内容，无需预先生成安装包 |
| `npm run market:check` | 使用完整的 Git 发布历史，核对稳定版索引及其固定提交。在已更新索引的 main 上运行 |
| `npm run dev -- --dump-config` | 核对临时 Web 配置是否包含 dsh-paper-atlas。实际加载由 Web 测试检查 |
| `npm run test:web` | 用临时 Web 工作区和预设回复验证阅读、任务确认、翻译、批注、笔记与离线导出 |
| `npm run test:web:structured` | 验证 PDF 与 HTML、LaTeX 配套导入、来源切换、表格追问、讲解回跳和离线输出 |

浏览器验收需要能从仓库解析 `playwright`，并提供 Chromium 和 DSH CLI。可用 `CHROME_BIN` 指定 Chrome 或 Chromium 可执行文件。开发启动器先用 `DSH_BIN` 或 PATH 中的 `dsh`，未指定且找不到命令时尝试本机 npx 缓存的 DSH 0.3.0-rc.4。

分别检查两条 PDF 路径。先在装有支持 TSV 的 Poppler 的主机上运行两个 Web 测试，再设置环境变量 `PAPER_ATLAS_PDF_ENGINE=builtin` 重跑，强制使用内置 PDFium。测试后取消该变量，另在没有 Poppler 的环境中验证自动切换。

长文滚动专项可用以下命令在阅读器测试中加入 80 页本地样稿。

```sh
PAPER_ATLAS_READER_ONLY=1 PAPER_ATLAS_LONG_READER=1 npm run test:web
```

## 手动复核

运行 `npm run demo -- --no-open`，在终端显示的本地入口打开 Web。使用模拟模型时，确认框应显示 `local-stub`。`npm run dev` 也用临时环境，但不加载演示回复。正常退出会清理临时工作区。

1. 用[两页降雨样稿](../README.md#五分钟上手)核对 87 mm 数据行，保存摘录并从页码跳回表格。未确认任务前不应产生插件模型调用。
2. 用[四页样稿](../scripts/fixture/references.pdf)检查窄栏、专注、搜索、书签及固定图表。对照 PDF 确认位置和高亮。
3. 用 [LoRA 样稿](../scripts/fixture/lora.pdf)取消一次翻译，再确认一次。检查用量，在「讲解」中确认「生成导读和自测」，再试做自测和追问。新建空白笔记，选「只分享手写内容」，确认副本不含自动讨论和论文原文。
4. 把导出范围切回「排除自动讨论」，保留内嵌原图，重新下载 HTML 并断网打开，核对正文、已译段落和图表。需要记录界面时，把 `PAPER_ATLAS_SCREENSHOTS` 指向临时输出目录再执行浏览器测试。只保留经过检查的示例图。
5. 在 Windows 桌面客户端[从解压目录安装](install.md#在-windows-桌面客户端试用候选版)。用默认和高缩放比例分别检查普通窗口、最大化和窄窗口。进入专注和沉浸，先用鼠标逐层退出，再用 Esc 重复。确认标题栏拖动区域和窗口按钮不会拦截点击。Linux Web 模拟标题栏只覆盖布局，原生窗口仍需单独验证。

## 核对交付物

[查看 1.0.0 验收记录](acceptance.md)。要保留最新 LoRA 离线示例，先建一个空目录，将 `PAPER_ATLAS_EXAMPLES` 指向该目录后运行 `npm run test:web`。测试通过后目录内会有 `lora.md` 和 `lora.html`。

### 发布稳定版

1. 在发布分支更新 `package.json`、使用指南和[更新记录](../CHANGELOG.md)。执行上方回归测试与 `npm run check:package`。候选版保留本地测试，跳过下面的正式发布步骤。
2. 在 Linux 上准备 Bash、Python 3、`markdown-it-py==3.0.0`、Poppler 和 Node.js。运行 `npm run build:release`，检查 `dist/` 下的安装包、离线 ZIP 和校验清单。解压 ZIP 后打开 `index.html` 测试图文导航和互动示例。
3. 将验证后的代码合入 `main`，在该提交创建与版本一致的标签，例如 `v1.0.0`。运行 `npm run market:add`，再运行 `npm run market:check`。单独提交 `index.json`，确保新版本的来源与标签指向同一提交。历史版本保持不变。
4. 获得发布授权后，一起推送 `main` 和该版本标签。GitHub Actions 校验标签、[稳定索引](https://raw.githubusercontent.com/HakureiPOI/dsh-paper-atlas/main/index.json)和安装包，生成 GitHub Release。核对发布页上的三个附件，下载到同一目录后运行 `sha256sum -c SHA256SUMS.txt`。在 DSH「发现」中刷新，检查旧版本能否更新。

### 排查入口

- 排查入口依次为 `index.js` 的宿主注册、`client/client.js` 加载的界面模块、`lib/notebook.js` 的会话与存储、`lib/model-tasks.js` 的模型授权及 `lib/export.js` 的副本生成。

[返回首页](../README.md) · [故障排查](troubleshooting.md)
