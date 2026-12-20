# PDFium

Paper Atlas 使用 [@hyzyla/pdfium 3.0.1](https://github.com/hyzyla/pdfium) 的本地 WebAssembly 构建。插件运行时从本目录读取引擎，不通过 CDN 加载。包装库的 MIT 许可证见 [LICENSE.md](LICENSE.md)，PDFium 及其依赖的许可和构建版本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 来源和更新

从 [npm 原始包](https://registry.npmjs.org/@hyzyla/pdfium/-/pdfium-3.0.1.tgz) 提取下列文件。该包的 SHA-512（Base64）为 `/SyNGvZh/XVIKRrKtLpAzowo8nLKWXRz3bQ2yJxoHrYsvhkIuW1q2MlmvMqekMtfy7+eAHp5gOHlp2xwGj9niQ==`。

| 上游文件 | 本目录文件 |
| --- | --- |
| dist/index.esm.js | index.js |
| dist/pdfium.wasm | pdfium.wasm |
| LICENSE.md | LICENSE.md |
| THIRD_PARTY_NOTICES.md | THIRD_PARTY_NOTICES.md |

升级时以 `npm pack @hyzyla/pdfium@版本号 --ignore-scripts` 下载确定版本，核对 npm 的完整性值，同时替换这四个文件并更新本文。保留上游原文件。适配逻辑在 `lib/portable/`，其中使用了底层 PDFium 接口。更新后需在不提供 Poppler 的环境中运行全部单元测试和两组 Web 验收，最后检查安装包。
