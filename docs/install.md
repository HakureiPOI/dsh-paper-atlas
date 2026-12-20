# 安装、迁移与卸载

日常使用推荐[在 DSH 内安装和更新](../README.md#在-dsh-里安装和更新)。无法从索引安装时，可从[正式发布页](https://github.com/HakureiPOI/dsh-paper-atlas/releases/tag/v1.0.0)下载本地包。只想体验时，可打开离线手册中的互动示例，或用同版本源码启动临时演示。

## 在运行 DSH 的主机检查环境

| 组件 | 要求与用途 |
| --- | --- |
| Node.js | `^24.22.3 \|\| >=26.13.1`，用 `node --version` 检查 |
| DSH CLI | `>=0.3.0-rc.4 <0.4.0-0`，已验证 `0.3.0-rc.4`。仅支持 Web 工作区所有者，未适配 Desktop 和终端界面 |
| pnpm | DSH 安装本地插件时使用，用 `pnpm --version` 检查。插件无需构建 |
| Poppler | 导入 PDF 和 arXiv 需要 `pdftotext`，渲染原版需要 `pdftoppm`。文字坐标依赖 `pdftotext -tsv`，可选的 `pdftohtml` 用于核对 PDF 内部链接。粘贴正文可跳过 |

Debian 或 Ubuntu 可安装 `poppler-utils`，macOS 可运行 `brew install poppler`。检查服务进程的 PATH 是否能找到这些命令。浏览器连到远端 DSH 时，在远端检查。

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
3. 通过索引安装的用户，刷新「发现」并点「更新」。原来安装 0.9.0 本地包的用户可用[新本地包直接覆盖](#安装本地包)。安装后回到原会话核对笔记、译文与「伴读设置 → 记录范围」。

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

下载发布页的 `dsh-paper-atlas-1.0.0.tgz` 或解压手册 ZIP，在安装包所在目录执行以下命令。请把安装包放在固定目录，安装后不要移动或删除。DSH 的 Web 配置可能保留指向该文件的本地依赖。

```sh
dsh plugin --profile web add ./dsh-paper-atlas-1.0.0.tgz
dsh web
```

若 Web 服务已运行，安装后重启原服务即可。刷新浏览器，进入会话，确认顶部有「伴读」或「发现论文」。按[五分钟上手](../README.md#五分钟上手)保存一条笔记，再重新打开原会话检查。

仅用于本机开发时，也可在插件源码根目录执行 `dsh plugin --profile web add .`，并保留该目录。源码链接和本地包都不参与 Git 索引更新。

## 用源码临时演示

在同版本源码根目录运行 `npm run demo`。可附加 `-- --no-open`，从终端复制临时 Web 入口。启动器使用独立的配置和会话，配有预设回复，无需模型密钥。

打开会话后按[五分钟上手](../README.md#五分钟上手)操作。要试翻译和追问，可导入 [LoRA 教学页](../scripts/fixture/lora.pdf)，点「双语 → 翻译全文」。确认模型显示 `local-stub` 后再点「确认调用」，随后试用[讲解和算例](discussion.md)。

按 Ctrl+C 正常退出时，临时配置、会话和笔记随之清除。需要留下的副本请提前下载到临时目录之外。

## 卸载与回退

执行 `dsh plugin --profile web remove dsh-paper-atlas`，重启 Web 服务并刷新。卸载会保留主机上的已有数据。需要回退时，先另存试用期间的新笔记，用原安装来源重装原版本，再按[备份与恢复](data.md#备份与恢复)核对升级前副本。

[返回首页](../README.md) · [故障排查](troubleshooting.md)
