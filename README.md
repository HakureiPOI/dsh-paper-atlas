# Paper Atlas 论文伴读

在 DeepSeek Harness 的 Web 会话右侧查看原版 PDF、逐段对照中英文，带着原文追问，把讨论和自己的想法持续写成 Markdown 与离线 HTML。

已验证 DSH `0.3.0-rc.4` 的 Web profile，使用 Node.js `^24.22.3 || >=26.13.1`。本版支持当前工作区所有者，暂未适配 Desktop 和终端。插件没有额外的 npm 运行时依赖。

## 先看效果

![专注阅读中，左侧原版的矩阵示意图和选中段落，右侧是对应的中英文](examples/reading.png)

下载 [离线 HTML 示例](examples/lora.html) 并用浏览器打开。在原文区切换「双语 / 中文 / 英文」，放大矩阵示意图，再试着把算例中的秩从 8 调到 16。也可以查看同一轮讨论的 [Markdown 笔记](examples/lora.md)。示例使用自编教学材料和预设演示回复。

有 DSH CLI 时，在 `dsh-paper-atlas` 仓库根目录执行以下命令可以试用完整侧栏，无需模型密钥。

```sh
npm run demo
```

1. 进入临时 Web 工作区，发送「我想讨论 arXiv:2106.09685」。侧栏应自动打开，识别编号。也可在已有会话顶部点击「伴读」。
2. 选择「本地 PDF」，导入 [英文教学页](scripts/fixture/lora.pdf)。保留使用模型和记录问答的勾选，点「开始伴读」。没有安装 Poppler 时，可用「粘贴正文」导入 [中文教学材料](scripts/fixture/lora.txt) 体验文字伴读。
3. 点「双语」和右上角的「专注」，再点击 PDF 中矩阵图上方的段落，查看对应译文。按 Esc 返回侧栏。
4. 到「讲解」调整滑块，点击「追问这个算例」。检查主对话输入框里的问题和出处，再按回车发送。到「笔记」里检查自动生成的内容，编辑、回放或下载两种格式。
5. 按 Ctrl+C 关闭演示。临时配置、会话和笔记随之清除，已下载的文件保留。

开发启动器优先使用 `DSH_BIN` 指定的程序或 PATH 中的 `dsh`，也能识别本机 npx 缓存的 `0.3.0-rc.4`。如果没有可用的 DSH，可先安装对应版本的 `@deepseek-ai/dsh`。使用 `npm run demo -- --no-open` 可在终端查看本地入口。

## 装入日常 Web 会话

需要 DSH CLI 和 pnpm。阅读 PDF 和 arXiv 论文还需要在运行 DSH 的主机上安装 Poppler，Linux 常见安装包为 `poppler-utils`，macOS 可用 `brew install poppler`。可用 `pdftotext -v` 和 `pdftoppm -v` 检查。下面几种安装方式任选其一，无需构建或运行安装脚本。

**从 0.1 升级**　旧版只保留提取的文字。打开原会话，点「补充原版 PDF」，重新导入内容完全相同的 PDF 即可补回图表和版式并保留笔记。重新下载的 arXiv 文件如果有变更，会作为另一篇论文打开。

**从旧版切换**　如果安装过 PaperLens，先运行 `dsh plugin --profile web remove dsh-paperlens`，避免新旧插件同时记录问答。卸载会保留已保存的笔记，Paper Atlas 会继续读取原有会话。

**从 GitHub 安装**　下列命令安装 [Paper Atlas](https://github.com/HakureiPOI/dsh-paper-atlas) 默认分支上的插件。

```sh
dsh plugin --profile web add 'github:HakureiPOI/dsh-paper-atlas'
```

在 DSH Web 的「插件 → 添加插件 → 安装第三方插件」中，也可直接填写 `github:HakureiPOI/dsh-paper-atlas`，不带命令和引号。

要固定版本，使用 `github:HakureiPOI/dsh-paper-atlas#COMMIT`，并用完整的 40 位提交 SHA 替换 `COMMIT`。DSH 0.3.0-rc.4 的插件管理器只对固定到完整提交的 Git 来源识别 Git 更新资格。

**链接本地源码**　在 `dsh-paper-atlas` 仓库根目录运行下列命令。链接安装后请保留源码目录。

```sh
dsh plugin --profile web add .
```

**安装本地压缩包**　若从 Git 克隆了源码，可先在仓库根目录执行 `npm pack --ignore-scripts` 生成安装包。进入安装包所在目录，运行下列命令。

```sh
dsh plugin --profile web add ./dsh-paper-atlas-0.2.0.tgz
```

安装后运行 `dsh web`，或按提示重启已有服务并刷新页面。使用 npx 启动 DSH 时，可将命令开头的 `dsh` 替换为 `npx @deepseek-ai/dsh@0.3.0-rc.4`。卸载使用 `dsh plugin --profile web remove dsh-paper-atlas`，不会清除已保存的笔记。

参考 [DSH 插件管理](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/cli/reference/README.zh.md#插件管理) 和 [pnpm 支持的安装来源](https://pnpm.io/package-sources)。

## 使用伴读

- **识别论文**　发送 `arXiv:2106.09685` 或 arxiv.org 的 abs、pdf、html 链接，插件会打开侧栏并预填编号。首次点击「开始伴读」才下载和分析。也可以直接在侧栏输入编号、上传 PDF 或粘贴文字。仅凭标题和聊天附件不会自动下载论文。
- **自动导入**　开启记录后可勾选「提到新的 arXiv 论文时自动导入并切换」。在还没有论文、编号框为空时，点击「等待下一条 arXiv 链接」可以让下一条带链接的提问也进入笔记。自动切换只在当前会话生效。
- **对着原文读**　打开 PDF 默认看「原版」，可以缩放、翻页和查看图表公式。「对照」把原版和可选中的段落放在一起，窄侧栏上下排列，宽屏左右排列。点击原版中的段落或图注会定位对应文字，点文字也可以回看原位置。「纯文」适合在窄栏里连续阅读。
- **切换语言**　点「双语」逐段显示原文和译文，点「中文」或「英文」只显示一种语言。语言开关控制文字区，原版保留论文印刷内容。翻译只处理正在阅读的页面，成功后缓存。翻译过程中或失败时仍可看原文，支持手动重试。
- **调整阅读环境**　点右上角「专注」展开阅读，按 Esc 返回侧栏。「Aa」里可以调整字号、切换暖纸背景和下载原 PDF。浏览器会记住字号、背景和上次读到的页码。放大镜可搜索原文和已翻译的段落。
- **追问和自测**　选中文字可摘录或追问。「讲解」提供概览、分步说明和可选自测。LoRA 另有可调整秩的单层算例。追问会将相关节选和定位标记放入 DSH 草稿，发送前可修改。保留标记即可从笔记回到页码和算例。
- **记录**　开启后，当前会话后续每轮正常结束的用户提问和助手最后一条可见文字回复都会进入笔记，包括临时跑题的内容。换话题请点「暂停」。关闭侧栏不会暂停。不会补录过往聊天、工具输出或模型思考。手动编辑的笔记不会被迟到的模型回复覆盖。
- **导出**　「笔记」支持新建、编辑、删除、按页回看和下载。Markdown 保存导读和笔记。HTML 还包含提取的论文正文和已译段落，可离线切换语言、搜索、答题和打印。下载时可选附上最近查看的 PDF 页图，最多 6 页，受图像缓存大小限制。默认不附页图和问答原文，笔记正文仍可能有摘录。分享前请检查内容。

## 数据和边界

- `pdftoppm` 在本机按页生成原版图像，段落定位依赖 `pdftotext -tsv` 的坐标。复杂分栏、公式和图中文字的提取可能有误，请以原版为准。扫描件可以看原版，翻译和搜索需要先做 OCR。粘贴正文无需 Poppler。
- PDF 最大 20 MiB，可浏览前 500 页。导读和原文搜索最多使用前 500 页中提取的约 10 万字符。粘贴文本最大 2 MiB，第一行作为标题，换页符可划分页码。
- 切换到双语或译文时，插件按需把论文标题和当前页文字交给会话模型，翻页会按所选语言继续翻译。每页最多 16,000 字符、200 段，可能分批调用并计费。不会把 PDF 或页图发送给翻译模型。回到「原版」可停止对后续页面的翻译。
- 「使用当前会话模型」默认勾选。启用后额外调用 DSH 当前模型，可能计费。每篇导读采样最多 40 页、约 3.6 万字符。每轮整理发送最多 2,000 字符的问题、6,000 字符的回答及最多 3,200 字符的关联页节选。模型分析与主聊天分开。自动记录本地最多保留每轮 6,000 字符提问和 14,000 字符回复。
- 关闭该选项会使用本地摘录。模型不可用、超时或结果不合格式时，同样保留本地摘录，之后可重试。主动发送至 DSH 主对话的内容仍由该会话模型处理。引文会按页核对文字，讲解、推断和自测仍需人工核实。
- 会话和论文分别用标识散列分目录，默认位于 `~/.dsh/paper-atlas/<会话>/<论文>/`。如果某个会话的 `session.json` 仅存在于旧目录 `~/.dsh/paperlens/<会话>/`，该会话继续在原目录读写，文件不会搬动。设置了 `DSH_HOME` 时，上述两个路径都以它代替 `~/.dsh`。
- 文件保存在运行 DSH 的主机，使用远端 DSH 时请注意主机位置。PDF 和 arXiv 导入会保存原文件 `source.pdf`。每次更新写入 `state.json`、`notes.md`、`notes.html`，均为明文。状态文件含论文文字、译文及已记录问答。外部修改过的 Markdown 会保留，后续生成稿另存为 `notes.generated.md`。建议从侧栏编辑，外部编辑不会反向同步。
- 切换论文后，在原会话重新导入相同内容可恢复笔记。不同版本文件可能有不同标识。当前版本只处理单篇伴读，不含文献库、分类或同步。

## 从源码验证

在 `dsh-paper-atlas` 仓库根目录运行以下命令。

```sh
npm run check
npm run dev -- --dump-config
npm run dev
npm pack --ignore-scripts
```

`npm run dev` 在临时环境加载源码，不启用演示模型。可用 `-- --no-open --port 39817` 指定本地端口。测试使用 Node 内置测试框架，没有 Poppler 时会跳过需要真实 PDF 转换的用例。可选浏览器回归测试需要可解析的 Playwright、Chromium 和支持 TSV 的 Poppler，运行 `npm run test:web`。使用本机 Chrome 时，可用 `CHROME_BIN` 指定其路径。测试只在临时会话里运行预设模型。

宿主入口在 `index.js`，侧栏在 `client.js`。论文导入和原版渲染在 `lib/paper.js` 和 `lib/pdf.js`，分页阅读和双语翻译在 `lib/reading.js` 和 `lib/translation.js`。导读、事件筛选、持久化和双格式导出分别在 `lib/analysis.js`、`lib/turns.js`、`lib/notebook.js` 和 `lib/export.js`。
