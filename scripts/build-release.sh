#!/usr/bin/env bash
# Assemble only the plugin, offline guide, checksums and GitHub release notes.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Expected a stable version" >&2; exit 1; }
mkdir -p dist
npm pack --offline --ignore-scripts --pack-destination dist --silent
node scripts/build-example.js
python3 scripts/build-guide.py
(
  cd dist
  sha256sum "dsh-paper-atlas-$version.tgz" "Paper-Atlas-$version.zip" > SHA256SUMS.txt
  sha256sum -c SHA256SUMS.txt
)
node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from 'node:fs'
import manifest from './package.json' with { type: 'json' }
const tag = 'v' + manifest.version
const [heading, ...lines] = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m)[1].split('\n')
if (heading.trim() !== tag) throw new Error('First changelog entry must match ' + tag)
const repo = 'https://github.com/HakureiPOI/dsh-paper-atlas'
const notes = lines.join('\n').replace(/\]\(((?:docs\/|README\.md)[^)]*)\)/g, '](' + repo + '/blob/' + tag + '/$1)')
const install = [
  '## 安装与更新',
  '已通过插件索引安装的用户，请在 DSH「发现」页刷新后点「更新」。首次安装可添加下方索引源。',
  'https://raw.githubusercontent.com/HakureiPOI/dsh-paper-atlas/main/index.json',
  '本地安装请下载 .tgz。完整 ZIP 内含相同的安装包、手册和互动示例，解压后打开 index.html。',
  '下载两个附件和校验清单到同一目录后，可运行 `sha256sum -c SHA256SUMS.txt`。',
]
writeFileSync('dist/release-notes.md', [notes.trim(), ...install].join('\n\n') + '\n')
JS
