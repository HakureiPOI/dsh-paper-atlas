# Paper Atlas 开发路线

`main` 是稳定版本。各项功能从 `develop/v0.5` 单独建分支，验证后保留合并记录。当前开发批次为前五项。

| 顺序 | 功能 | 分支 | 状态 |
| --- | --- | --- | --- |
| 01 | 阅读历史与书签 | `feat/reading-history` | 已验证 |
| 02 | 全文交叉引用 | `feat/cross-references` | 已验证 |
| 03 | 引用预览 | `feat/reference-preview` | 已验证 |
| 04 | 图表、公式与算法导航 | `feat/visual-index` | 已验证 |
| 05 | 固定参考窗口 | `feat/pinned-reference` | 已验证 |

本批在临时 DSH Web 环境使用本地样稿和预设模型回复验证。运行 `npm run check` 检查语法和单元测试，运行 `npm run test:web` 检查浏览器交互。后者需要 Playwright、Chrome、DSH CLI 和 Poppler。

本批之后的候选功能包括分栏调整、沉浸阅读、排版、搜索面板、章节折叠和快捷键。
