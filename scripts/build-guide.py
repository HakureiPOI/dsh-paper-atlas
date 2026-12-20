"""Build a self-contained guide from the release tgz and demo in dist/ (markdown-it-py 3)."""
import hashlib
import json
import posixpath
import re
from html import unescape
from pathlib import Path
from urllib.parse import unquote, urlsplit
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
INDEX = "https://raw.githubusercontent.com/HakureiPOI/dsh-paper-atlas/main/index.json"
PAGES = {
    "README": "五分钟上手", "docs/install": "安装与升级", "docs/reading": "阅读与定位",
    "docs/structured-source": "补充源文件", "docs/layout-editor": "版面纠错",
    "docs/translation": "翻译与术语", "docs/discussion": "追问与讲解",
    "docs/notes": "笔记与分享", "docs/data": "模型费用与备份",
    "docs/troubleshooting": "故障排查", "docs/acceptance": "验收记录",
    "docs/maintenance": "维护与复测", "CHANGELOG": "更新记录",
}
FIXTURES = ("lora.pdf", "technical.pdf", "references.pdf", "technical-source.html", "technical-source.tex")
IMAGES = ("reading", "consent", "visual-index", "pinned-reference", "glossary", "translation-center", "source-guide")
MD = MarkdownIt("commonmark", {"html": False}).enable("table")


def output(page):
    return "index.html" if page == "README" else page + ".html"


def local_link(href):
    url = urlsplit(href)
    if url.scheme or url.netloc:
        return href
    path = url.path
    if path in ("index.json", "../index.json"):
        return INDEX
    if path.endswith(".md") and "examples/" not in path:
        filename = posixpath.basename(path).removesuffix(".md")
        return url._replace(path=posixpath.join(posixpath.dirname(path), output(filename))).geturl()
    return href


def render(page, version):
    prefix = "../" if "/" in page else ""
    tokens = MD.parse((ROOT / (page + ".md")).read_text(encoding="utf-8"))
    for n, token in enumerate(tokens):
        if token.type == "heading_open":
            anchor = re.sub(r"[^\w\- ]", "", tokens[n + 1].content.casefold()).replace(" ", "-")
            token.attrSet("id", anchor)
        for child in token.children or []:
            if child.type == "link_open":
                child.attrSet("href", local_link(child.attrGet("href")))

    body = MD.renderer.render(tokens, MD.options, {})
    body = body.replace("<table>", '<div class="grid"><table>').replace("</table>", "</table></div>")
    if page == "README":
        body = body.replace("</p>", """</p><div class="trial">
<a href="examples/lora.html">打开双语互动示例 ↗</a>
<a href="docs/install.html">安装与升级</a>
<a href="docs/data.html">费用与隐私</a></div>""", 1)

    nav = []
    for n, (key, title) in enumerate(PAGES.items(), 1):
        active = ' aria-current="page"' if key == page else ""
        nav.append(f'<a href="{prefix}{output(key)}"{active}><span>{n:02}</span>{title}</a>')
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{PAGES[page]} · Paper Atlas</title><link href="{prefix}manual.css" rel="stylesheet"></head>
<body><div class="wrap"><aside><a class="brand" href="{prefix}index.html">
<svg width="29" height="29" viewBox="0 0 24 24" fill="none" stroke="var(--brand)"
 stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l3 1M6 13l3 1M18 9l-3 1"/></svg>
Paper Atlas</a><small>离线使用指南 · {version}</small>
<nav aria-label="使用指南">{''.join(nav)}</nav></aside><main>{body}
<footer>Paper Atlas · {version}　<a href="{prefix}examples/lora.html">双语互动示例</a>
<a href="{prefix}docs/acceptance.html">验收记录</a></footer></main></div></body></html>"""


def check_links(files):
    for source in map(output, PAGES):
        for attr in re.findall(r'(?:href|src)="([^"]+)"', files[source].decode()):
            url = urlsplit(unescape(attr))
            if url.scheme == "https":
                continue
            path = posixpath.join(posixpath.dirname(source), unquote(url.path))
            target = posixpath.normpath(path) if url.path else source
            if target == "scripts/fixture" and not url.fragment:
                continue
            anchor = f'id="{unquote(url.fragment)}"'.encode()
            if target not in files or (url.fragment and anchor not in files[target]):
                raise ValueError(f"Broken guide link in {source}: {attr}")


def main():
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Expected a stable package version")
    name = "Paper-Atlas-" + version
    package = f"dsh-paper-atlas-{version}.tgz"
    tgz = (DIST / package).read_bytes()
    files = {
        package: tgz,
        "SHA256SUMS.txt": f"{hashlib.sha256(tgz).hexdigest()}  {package}\n".encode(),
        "manual.css": (ROOT / "scripts/manual.css").read_bytes(),
        "examples/lora.html": (DIST / "lora.html").read_bytes(),
        "examples/lora.md": (ROOT / "examples/lora.md").read_bytes(),
    }
    for filename in FIXTURES:
        path = f"scripts/fixture/{filename}"
        files[path] = (ROOT / path).read_bytes()
    for image in IMAGES:
        path = f"examples/{image}.png"
        files[path] = (ROOT / path).read_bytes()
    for page in PAGES:
        files[output(page)] = render(page, version).encode()
    check_links(files)

    # Package only the explicit manifest, never previous output or local files.
    archive = DIST / (name + ".zip")
    with ZipFile(archive, "w") as bundle:
        for path, data in sorted(files.items()):
            dest = DIST / name / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            entry = ZipInfo(f"{name}/{path}", date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=8)
    print(f"{archive.name}: {len(files)} files, {len(PAGES)} pages")


if __name__ == "__main__":
    main()
