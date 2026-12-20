# Paper Atlas 开发路线

第一批阅读功能随 0.5.0 合入 `main`，第二批随 0.6.0 合入，第三批随 0.7.0 合入。下表中的分支名用于追溯本地开发记录。推荐通过 [DSH 插件索引](README.md#在-dsh-里安装和更新)安装和更新。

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
| 12 | 翻译管理与按章重译 | `feat/translation-center` | 已验证 |
| 13 | 论文术语管理 | `feat/glossary` | 已验证 |
| 14 | 划词高亮与批注 | `feat/annotations` | 已验证 |
| 15 | PDF 版面纠错 | `feat/layout-editor` | 已验证 |
| 16 | HTML 与 LaTeX 结构匹配 | `feat/structured-source` | 已验证 |

验证使用临时 DSH Web 环境、本地样稿和预设模型回复。`npm run check` 检查语法和单元测试，`npm run test:web` 和 `npm run test:web:structured` 检查浏览器交互。浏览器测试需要 Playwright、Chrome、DSH CLI 和 Poppler。
