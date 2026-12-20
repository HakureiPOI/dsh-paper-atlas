# Paper Atlas 论文伴读 · Beta

这是 Paper Atlas 的 DSH 测试版索引。正式版与 Beta 共用同一份插件和笔记。添加索引不会更换当前版本，点击「更新」并确认后才会替换插件。试用前请[备份会话和论文目录](https://github.com/HakureiPOI/dsh-paper-atlas/blob/main/docs/data.md#备份与恢复)。

## 添加测试源

1. 在 DSH「插件 → 实验性插件」中启用「自定义插件索引」。已有「发现」页可跳过。
2. 打开「插件 → 发现 → 添加索引源」。已有正式源时，点左上角的索引名称，在「管理索引源」中添加下方地址。可以保留正式源。
3. 选择「Paper Atlas 论文伴读 · Beta」，刷新后核对版本。首次安装点「安装」，已从正式索引安装的用户点「更新」，确认起止版本后完成更新。

```text
https://raw.githubusercontent.com/HakureiPOI/dsh-paper-atlas/beta/index.json
```

若无法访问 Raw，可改选「Git 仓库」，仓库填 `https://github.com/HakureiPOI/dsh-paper-atlas`，索引文件路径填 `index.json`，Git 引用填 `beta`。两种方式都需要 DSH 所在的机器能从 GitHub 获取插件。

## 常见情况

- **已有正式版**　通过正式索引或同仓库完整提交安装的 1.0.0，可在 Beta 源更新到 [1.0.1-rc.1](https://github.com/HakureiPOI/dsh-paper-atlas/commit/b94858f6af6b84505657df647a30fe41ac0b2c17)。该候选版内置 PDF 引擎，并为 Windows 桌面标题栏预留空间。
- **没有更新按钮**　核对当前索引、DSH 兼容范围和已安装版本。相同或更高版本不会重复更新。若安装来源是本地目录、TGZ 或未固定提交的分支，先备份，卸载旧插件并保留数据，再从 Beta 索引安装一次。
- **回到正式版**　切换到[正式索引](https://raw.githubusercontent.com/HakureiPOI/dsh-paper-atlas/main/index.json)，待正式版高于已安装的测试版后点击「更新」。例如 1.0.1 正式版高于 1.0.1-rc.1。需要提前退回旧版本时，请[备份并重新安装](https://github.com/HakureiPOI/dsh-paper-atlas/blob/main/docs/install.md#卸载与回退)。移除索引不会降级插件。

## 维护索引

`beta` 分支只保存索引、校验脚本和说明。插件源码来自各预发布版本固定的 Git 提交。请保留这些提交所在的远端分支或标签，直到提交已由其他长期引用保留。请勿将索引分支合入 `main`，也不要把本分支当作插件安装地址。

使用包含候选提交的完整仓库，在 `beta` 分支用 Node.js 26 运行以下命令。下例重复添加首个候选版不会生成重复记录。更新时请将哈希换成已验证、已推送的插件提交。

```sh
git fetch origin
node beta.mjs --add b94858f6af6b84505657df647a30fe41ac0b2c17
node beta.mjs --check
node --test beta.test.mjs
git diff -- index.json
```

只接收 `X.Y.Z-beta.N` 和 `X.Y.Z-rc.N`，N 从 1 开始，版本必须递增。索引中加入正式版会改变 DSH 的默认版本选择。发布前在 DSH「发现」核对目标版本及更新提示，确认后仅提交索引改动并推送 `beta` 分支。脚本不会推送、创建标签或发布 GitHub Release。
