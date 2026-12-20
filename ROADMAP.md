# Paper Atlas 开发路线

第一批阅读功能随 0.5.0 合入 `main`，第二批随 0.6.0 合入。下表中的分支名用于追溯本地开发记录。安装时请使用默认分支或指定完整的提交 SHA。

| 顺序 | 功能 | 分支 | 状态 |
| --- | --- | --- | --- |
| 01 | 阅读历史与书签 | `feat/reading-history` | 已验证 |
| 02 | 全文交叉引用 | `feat/cross-references` | 已验证 |
| 03 | 引用预览 | `feat/reference-preview` | 已验证 |
| 04 | 图表、公式与算法导航 | `feat/visual-index` | 已验证 |
| 05 | 固定参考窗口 | `feat/pinned-reference` | 已验证 |
| 06 | 对照分栏调整 | `feat/split-view` | 已验证 |
| 07 | 沉浸阅读 | `feat/immersive-reading` | 已验证 |
| 08 | 正文排版 | `feat/typography` | 已验证 |
| 09 | 搜索面板 | `feat/search-panel` | 已验证 |
| 10 | 章节折叠 | `feat/section-folding` | 已验证 |
| 11 | 阅读快捷键 | `feat/reader-shortcuts` | 已验证 |

本批在临时 DSH Web 环境使用本地样稿和预设模型回复验证。运行 `npm run check` 检查语法和单元测试，运行 `npm run test:web` 检查浏览器交互。后者需要 Playwright、Chrome、DSH CLI 和 Poppler。

论文解析与批注等后续功能仍在本地分支中。
