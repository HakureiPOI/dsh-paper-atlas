# 安装、迁移与卸载

正式版 1.0.0 可[在 DSH 内安装和更新](../README.md#在-dsh-里安装和更新)，也可从[正式发布页](https://github.com/HakureiPOI/dsh-paper-atlas/releases/tag/v1.0.0)下载本地包。候选版 1.0.1-rc.1 仅供本地试用，未加入插件索引。

## 在 Windows 桌面客户端试用候选版

1. 若已安装 Paper Atlas，先保存草稿、停止任务并[备份原会话和论文目录](data.md#备份与恢复)。保留原安装包或来源，方便回退。
2. 将 `dsh-paper-atlas-1.0.1-rc.1-local.zip` 解压到固定位置。找到直接包含 `package.json` 和 `cordis.patch.yml` 的 `dsh-paper-atlas` 文件夹，复制该文件夹的完整路径，例如 `C:\Plugins\dsh-paper-atlas`。
3. 在 DSH「插件 → 添加插件」粘贴目录路径，核对名称和版本后安装，点「立即启用」。若提示同名插件已安装，确认备份后在「已安装插件」卸载旧版，再添加本地目录。保留数据目录。
4. 打开会话，点「伴读 → 本地 PDF」。导入一份带文字层的 PDF，检查「原版」和「正文」，再试一次「专注 → 沉浸 → 退出沉浸 → 退出专注」。

**安装后请保留解压目录。** 从本地安装无需访问 GitHub。若以后需要恢复「发现」更新，请[切换到插件索引](#切换到插件索引)。本次用 Linux 上的 DSH Web 模拟 Windows 标题栏，尚未在 Windows 桌面客户端实测。

## 在运行 DSH 的主机检查环境

| 组件 | 要求与用途 |
| --- | --- |
| Node.js | `^24.22.3 \|\| >=26.13.1`，用 `node --version` 检查 |
| DSH CLI | 自建 Web 服务使用 `>=0.3.0-rc.4 <0.4.0-0`，已验证 `0.3.0-rc.4`。伴读限工作区所有者使用，终端界面没有阅读侧栏 |
| pnpm | DSH 安装本地插件时使用，用 `pnpm --version` 检查。插件无需构建 |
| Poppler | 1.0.1-rc.1 可选。1.0.0 的 PDF 和 arXiv 阅读需要 `pdftotext` 与 `pdftoppm`，提取文字坐标需支持 `-tsv`。可选的 `pdftohtml` 用于核对 PDF 内部链接 |

候选版优先使用主机已有的 Poppler 工具，缺失时自动改用随插件安装的 PDFium（WebAssembly）。解析本地 PDF 无需下载引擎或调用模型。扫描件可看原图，检索和翻译需先做 OCR。导入 arXiv 仍需联网下载论文。

以下命令用于检查自建 Web 服务，最后三行仅在使用 Poppler 时需要。Debian 或 Ubuntu 可安装 `poppler-utils`，macOS 可运行 `brew install poppler`。浏览器连到远端 DSH 时，在远端检查。

```sh
node --version
dsh --version
pnpm --version
pdftotext -v
pdftotext -h 2>&1 | grep -- -tsv
pdftoppm -v
```

## 已有旧版时先做这几步

1. 保存草稿，停止伴读任务和记录。[备份会话与论文目录](data.md#备份与恢复)，保留原插件版本和安装来源。升级时沿用同一个系统用户、`DSH_HOME` 和 Web 配置。
2. 装过 PaperLens 的用户先执行 `dsh plugin --profile web remove dsh-paperlens`，避免两个插件重复记录。保留旧数据目录。
3. 通过索引安装的用户，刷新「发现」并点「更新」。原来通过 DSH CLI 安装 0.9.0 或 1.0.0 本地包的用户可用[新本地包直接覆盖](#安装本地包)。安装后回到原会话核对笔记、译文与「伴读设置 → 记录范围」。

| 原版本 | 首次打开原会话时检查 |
| --- | --- |
| 0.9 | 确认正在读的论文和已保存的笔记。重启服务后如需自动整理，重新授权次数 |
| 0.4 至 0.7 | 已保存的 PDF 可在主机补建索引。旧版仅有开关的问答记录若已开启，迁移为「仅保存带本文引用的追问」。不会继承旧模型开关。需加入结构化内容时才重新导入相同 PDF 并附源文件 |
| 0.2、0.3 | 旧版面重新分段时按原文匹配译文，已有旧译文会备份为 `translations.v0.2.json` 或 `translations.v0.3.json`。未匹配段落需自行确认续译 |
| 0.1 | 仅存了文字。点「补充原版 PDF」，导入字节完全相同的文件以找回图表和版式。重新下载的文件可能对应另一篇记录 |

## 切换到插件索引

- 通过本索引或同一仓库的完整提交安装后，DSH 可识别当前来源并提示兼容的新版本。请使用[首页的索引地址](../README.md#在-dsh-里安装和更新)。若无法访问 Raw，支持 Git 索引的 DSH 也可使用 `https://github.com/HakureiPOI/dsh-paper-atlas`，索引路径与 Git 引用留空。
- 通过分支、标签、源码链接或本地包安装的用户，添加索引不会自动切换来源。先备份，记下旧来源。若「发现」无法直接安装或提示同名冲突，可用 `dsh plugin --profile web remove dsh-paper-atlas` 移除旧安装，重启 Web 服务，经「发现」重新安装。保留原会话和 `DSH_HOME` 中的论文目录。

## 安装本地包

自建 Web 服务可使用发布页的 `dsh-paper-atlas-1.0.0.tgz` 或手册 ZIP 内的同名包。在安装包所在目录执行以下命令。试用候选版时，将文件名换成 `dsh-paper-atlas-1.0.1-rc.1.tgz`。请把安装包放在固定目录，安装后不要移动或删除。DSH 的 Web 配置可能保留指向该文件的本地依赖。

```sh
dsh plugin --profile web add ./dsh-paper-atlas-1.0.0.tgz
dsh web
```

已在隔离的 Linux 环境中用 DSH CLI 0.3.0-rc.4 验证从 1.0.0 本地包覆盖升级到 1.0.1-rc.1。若 Web 服务已运行，安装后重启原服务即可。刷新浏览器，进入会话，确认顶部有「伴读」或「发现论文」。按[五分钟上手](../README.md#五分钟上手)保存一条笔记，再重新打开原会话检查。

仅用于本机开发时，也可在插件源码根目录执行 `dsh plugin --profile web add .`，并保留该目录。源码链接和本地包都不参与 Git 索引更新。

## 用源码临时演示

在同版本源码根目录运行 `npm run demo`。可附加 `-- --no-open`，从终端复制临时 Web 入口。启动器使用独立的配置和会话，配有预设回复，无需模型密钥。

打开会话后按[五分钟上手](../README.md#五分钟上手)操作。要试翻译和追问，可导入 [LoRA 教学页](../scripts/fixture/lora.pdf)，点「双语 → 翻译全文」。确认模型显示 `local-stub` 后再点「确认调用」，随后试用[讲解和算例](discussion.md)。

按 Ctrl+C 正常退出时，临时配置、会话和笔记随之清除。需要留下的副本请提前下载到临时目录之外。

## 卸载与回退

执行 `dsh plugin --profile web remove dsh-paper-atlas`，重启 Web 服务并刷新。卸载会保留主机上的已有数据。需要回退时，先另存试用期间的新笔记，用原安装来源重装原版本，再按[备份与恢复](data.md#备份与恢复)核对升级前副本。

[返回首页](../README.md) · [故障排查](troubleshooting.md)
