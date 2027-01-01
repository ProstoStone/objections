#!/usr/bin/env python3
"""Build the notebook shell and canonical article pages from two source HTML files."""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
from dataclasses import dataclass
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
ORIGIN = "https://prostostone.github.io/objections/"
LANGS = ("ru", "en")
IDS = [f"{i:03}" for i in range(1, 205)]
SOURCE_MARKER = ' data-catalogue-source="1"'
ROBOTS = '<meta name="robots" content="noindex,follow">'
CORPUS = '<div id="corpus" class="prose">'
SECTION = re.compile(r'<section data-s="(\d+)"><h2>(.*?)</h2>(.*?)</section>', re.S)
DETAIL = re.compile(
    r'<details id="cr-(\d{3})" data-min="(\d+)"><summary>CR-\1 · <span>(.*?)</span></summary>'
    r'\s*<article>(.*?)</article>\s*</details>', re.S)
LOCAL_REF = re.compile(r'href="#cr-(\d{3})"')
ABSOLUTE_LINK = re.compile(r'<a href="(https?://[^"]+)">')
FOOTER = '<div class="catalog-footer-tail">'
CLOSING = '</div></body></html>'


def base(lang: str) -> str:
    return ORIGIN + ("en/" if lang == "en" else "")


def directory(lang: str) -> Path:
    return Path("en") if lang == "en" else Path(".")


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def plain(value: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", value)).split())


def canonical(lang: str, article_id: str) -> str:
    return base(lang) + f"cr-{article_id}.html"


@dataclass(frozen=True)
class Entry:
    id: str
    minutes: str
    title: str
    body: str
    section: str


@dataclass(frozen=True)
class Corpus:
    lang: str
    source: str
    prefix: str
    suffix: str
    header: str
    translation_note: str
    footer: str
    groups: tuple[tuple[int, str, tuple[Entry, ...]], ...]

    @property
    def entries(self) -> list[Entry]:
        return [entry for _, _, entries in self.groups for entry in entries]


def extract(source: str, lang: str) -> Corpus:
    """Fail closed if the original source shape, IDs or references are unexpected."""
    if len(source.encode("utf-8")) >= 5_000_000:
        raise ValueError(f"{lang}: authoritative source exceeds the current search reader 5 MB limit; coordinate its reader before publication")
    if source.count(SOURCE_MARKER) != 1 or source.count(ROBOTS) != 1:
        raise ValueError(f"{lang}: missing source/noindex marker")
    if not source.startswith(f'<!doctype html>\n<html lang="{lang}"'):
        raise ValueError(f"{lang}: source language mismatch")
    if source.count(CORPUS) != 1 or source.count(FOOTER) != 1:
        raise ValueError(f"{lang}: missing corpus or footer")
    a = source.index(CORPUS) + len(CORPUS)
    b = source.index(FOOTER, a)
    corpus_text = source[a:b]
    groups = list(SECTION.finditer(corpus_text))
    if len(groups) != 16 or [int(m[1]) for m in groups] != list(range(16)):
        raise ValueError(f"{lang}: section sequence changed")
    if SECTION.sub("", corpus_text)[len(corpus_text[:groups[0].start()]):].strip():
        raise ValueError(f"{lang}: unexpected markup between sections")
    parsed = []
    for group in groups:
        entries = list(DETAIL.finditer(group[3]))
        if not entries or DETAIL.sub("", group[3]).strip():
            raise ValueError(f"{lang}: incomplete article extraction in section {group[1]}")
        rows = tuple(Entry(d[1], d[2], plain(d[3]), d[4], plain(group[2])) for d in entries)
        parsed.append((int(group[1]), group[2], rows))
    rows = [d for _, _, group in parsed for d in group]
    if sorted(x.id for x in rows) != IDS or len({x.id for x in rows}) != len(IDS):
        raise ValueError(f"{lang}: expected exactly 204 article IDs")
    for entry in rows:
        if not entry.title or not entry.body or not entry.body.startswith("<p>"):
            raise ValueError(f"{lang}: missing article title or body: {entry.id}")
        if any(ref not in IDS for ref in LOCAL_REF.findall(entry.body)):
            raise ValueError(f"{lang}: unknown cross-reference: {entry.id}")
        for href in re.findall(r'href="([^"]+)"', entry.body):
            if not href.startswith(("https://", "http://", "#cr-")):
                raise ValueError(f"{lang}: unsupported relative source link {href}")
            if href.startswith("#") and not re.fullmatch(r'#cr-\d{3}', href):
                raise ValueError(f"{lang}: unsupported local source link {href}")
    prologue = corpus_text[:groups[0].start()]
    header = re.search(r"<header\b.*?</header>", prologue, re.S)
    if not header:
        raise ValueError(f"{lang}: missing catalogue header")
    note = prologue[header.end():].strip()
    if note and not re.fullmatch(r"<p>.*?</p>", note, re.S):
        raise ValueError(f"{lang}: unexpected note markup")
    if not source.endswith(CLOSING + "\n") and not source.endswith(CLOSING):
        raise ValueError(f"{lang}: unexpected closing markup")
    footer = source[b:source.rfind(CLOSING)].strip()
    return Corpus(lang, source, source[:a], source[b:], header[0], note, footer, tuple(parsed))


def notebook(data: Corpus, js_digest: str, css_digest: str, rear_cover_digest: str) -> str:
    lang = data.lang
    prefix = data.prefix.replace(SOURCE_MARKER, "", 1).replace(
        ROBOTS, f'<link rel="canonical" href="{base(lang)}">', 1
    ).replace(CORPUS, '<div id="corpus" class="prose" data-corpus-source="corpus.html">', 1)
    prefix, n = re.subn(r'(catalog\.js\?v=)[^"]+', rf'\g<1>{js_digest}', prefix, count=1)
    if n != 1:
        raise ValueError(f"{lang}: notebook JS entry not found")
    prefix, n = re.subn(r'(catalog\.css\?v=)[^"]+', rf'\g<1>{css_digest}', prefix, count=1)
    if n != 1:
        raise ValueError(f"{lang}: notebook CSS entry not found")
    assets = "../" if lang == "en" else "./"
    prefix = re.sub(r'(<link rel="stylesheet" href="[^"]*catalog\.css\?v=[^"]+">)',
                    lambda m: m[1] + f'\n<link rel="stylesheet" href="{assets}rear-cover.css?v={rear_cover_digest}">', prefix, count=1)
    prefix = prefix.replace("</head>", '<script defer id="mf-ecosystem-analytics-loader" src="/assets/ecosystem-analytics.js"></script>\n</head>', 1)
    sections = [data.header, data.translation_note]
    for section_id, title, rows in data.groups:
        links = "\n".join(
            f'<li id="cr-{entry.id}"><span id="list/cr-{entry.id}"></span>'
            f'<a href="./cr-{entry.id}.html">CR-{entry.id} · {esc(entry.title)}</a></li>'
            for entry in rows
        )
        sections.append(f'<section data-s="{section_id}"><h2>{title}</h2>\n<ul>\n{links}\n</ul>\n</section>')
    return prefix + "\n" + "\n".join(x for x in sections if x) + "\n" + data.suffix


def description(entry: Entry) -> str:
    match = re.match(r"<p>(.*?)</p>", entry.body, re.S)
    if not match:
        raise ValueError(f"{entry.id}: missing abstract")
    abstract = re.sub(r"^(Abstract|Аннотация)\.\s*", "", plain(match[1]))
    # This is an excerpt of the existing abstract, not generated article prose.
    if len(abstract) <= 220:
        return abstract
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-ZА-ЯЁ])", abstract, maxsplit=1)
    if 60 <= len(sentences[0]) <= 220:
        return sentences[0]
    return abstract[:219].rsplit(" ", 1)[0] + "…"


def external_link(match: re.Match[str]) -> str:
    url = urlsplit(html.unescape(match[1]))
    if url.scheme == "https" and url.hostname == "prostostone.github.io" and url.port in (None, 443):
        return match[0]
    return match[0][:-1] + ' target="_blank" rel="noopener noreferrer">'


def bibliography_urls(lang: str, entry: Entry) -> list[str]:
    """Read citation URLs from the existing bibliography only."""
    heading = "Sources and references" if lang == "en" else "Источники и литература"
    marker = f"<h3>{heading}</h3>"
    if entry.body.count(marker) != 1:
        raise ValueError(f"{lang}: missing or ambiguous bibliography: {entry.id}")
    section = entry.body.split(marker, 1)[1].split("<h3>", 1)[0]
    result: dict[str, None] = {}
    for raw in re.findall(r'<a href="([^"]+)"', section):
        href = html.unescape(raw)
        if re.fullmatch(r"#cr-\d{3}", href):
            href = canonical(lang, href[4:])
        if urlsplit(href).scheme not in ("http", "https"):
            raise ValueError(f"{lang}: unsupported bibliography URL: {href}")
        result[href] = None
    if not result:
        raise ValueError(f"{lang}: missing bibliography URLs: {entry.id}")
    return list(result)


def article_page(data: Corpus, entry: Entry, css_digest: str, article_css_digest: str) -> str:
    lang = data.lang
    en = lang == "en"
    other = "ru" if en else "en"
    name = "Catalog of Criticism" if en else "Каталог критики"
    notebook_label = "Open in the catalog" if en else "Открыть в каталоге"
    catalogue_label = "All articles" if en else "Все статьи"
    article_link = canonical(lang, entry.id)
    description_text = description(entry)
    title = f"CR-{entry.id} · {entry.title} - {name}"
    assets = "../" if en else "./"
    structured = {
        "@context": "https://schema.org", "@type": "Article",
        "url": article_link, "mainEntityOfPage": article_link,
        "headline": entry.title, "description": description_text,
        "identifier": f"CR-{entry.id}", "inLanguage": lang, "articleSection": entry.section,
        "isPartOf": {"@type": "CollectionPage", "url": base(lang), "name": name},
        ("translationOfWork" if en else "workTranslation"): {
            "@type": "Article", "url": canonical(other, entry.id), "inLanguage": other},
        "citation": [{"@type": "CreativeWork", "url": href}
                     for href in bibliography_urls(lang, entry)],
    }
    ld = json.dumps(structured, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    # Only cross-reference routing and external link attributes change article markup.
    article_body = LOCAL_REF.sub(lambda m: f'href="./cr-{m[1]}.html"', entry.body)
    article_body = ABSOLUTE_LINK.sub(external_link, article_body)
    translation_note = f'<aside class="article-translation">{data.translation_note}</aside>' if data.translation_note else ""
    return f'''<!doctype html>
<html lang="{lang}" data-article="yes">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description_text)}">
<link rel="canonical" href="{article_link}">
<link rel="alternate" hreflang="ru" href="{canonical("ru", entry.id)}">
<link rel="alternate" hreflang="en" href="{canonical("en", entry.id)}">
<link rel="alternate" hreflang="x-default" href="{canonical("ru", entry.id)}">
<link rel="icon" href="{assets}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{assets}catalog.css?v={css_digest}">
<link rel="stylesheet" href="{assets}article.css?v={article_css_digest}">
<link rel="stylesheet" href="https://prostostone.github.io/assets/ecosystem-footer.css?v=2">
<script type="application/ld+json">{ld}</script>
<script defer id="mf-ecosystem-analytics-loader" src="/assets/ecosystem-analytics.js"></script>
</head>
<body>
<main id="corpus" class="prose">
<header id="catalogue-text-top" class="canonical-header">
<nav aria-label="{esc(name)}"><a href="./">{esc(catalogue_label)}</a><a href="./#list/cr-{entry.id}">{esc(notebook_label)}</a></nav>
<a class="lang" lang="{other}" hreflang="{other}" href="{canonical(other, entry.id)}">{other.upper()}</a>
</header>
<p class="canonical-section">CR-{entry.id} · {esc(entry.section)}</p>
<h1>{esc(entry.title)}</h1>
{translation_note}
<article id="cr-{entry.id}">
{article_body}
</article>
{data.footer}
</main>
</body>
</html>
'''


def versioned_rear_cover_css(root: Path) -> str:
    """Keep the editable cover CSS and refresh only the image cache key."""
    image_digest = hashlib.sha256((root / "rear-cover.webp").read_bytes()).hexdigest()[:12]
    css = (root / "rear-cover.css").read_text(encoding="utf-8")
    css, count = re.subn(r'url\("rear-cover\.webp(?:\?v=[^"]*)?"\)',
                         f'url("rear-cover.webp?v={image_digest}")', css)
    if count != 1:
        raise ValueError("expected one rear cover image URL")
    return css


def generated(root: Path, only: set[str] | None = None) -> dict[Path, str]:
    rear_cover_css = versioned_rear_cover_css(root)
    rear_cover_digest = hashlib.sha256(rear_cover_css.encode("utf-8")).hexdigest()[:12]
    result = {Path("rear-cover.css"): rear_cover_css}
    js_digest = hashlib.sha256((root / "catalog.js").read_bytes()).hexdigest()[:12]
    css_digest = hashlib.sha256((root / "catalog.css").read_bytes()).hexdigest()[:12]
    article_css_digest = hashlib.sha256((root / "article.css").read_bytes()).hexdigest()[:12]
    urls = [base(lang) for lang in LANGS]
    corpora = [extract((root / directory(lang) / "corpus.html").read_text(encoding="utf-8"), lang) for lang in LANGS]
    if [(s, [e.id for e in rows]) for s, _, rows in corpora[0].groups] != [(s, [e.id for e in rows]) for s, _, rows in corpora[1].groups]:
        raise ValueError("RU/EN article order or section membership differs")
    for data in corpora:
        result[directory(data.lang) / "index.html"] = notebook(data, js_digest, css_digest, rear_cover_digest)
        for entry in data.entries:
            if only is None or entry.id in only:
                result[directory(data.lang) / f"cr-{entry.id}.html"] = article_page(data, entry, css_digest, article_css_digest)
                urls.append(canonical(data.lang, entry.id))
    result[Path("sitemap.xml")] = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"  <url><loc>{xml_escape(url)}</loc></url>\n" for url in urls
    ) + "</urlset>\n"
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare all generated pages without writing")
    args = parser.parse_args()
    files = generated(ROOT)
    if args.check:
        stale = [str(path) for path, content in files.items() if not (ROOT / path).is_file() or (ROOT / path).read_bytes() != content.encode("utf-8")]
        expected = {path for path in files if re.fullmatch(r"cr-\d{3}\.html", path.name)}
        extras = sorted(str(p.relative_to(ROOT)) for d in (ROOT, ROOT / "en") for p in d.glob("cr-*.html") if p.relative_to(ROOT) not in expected)
        if stale or extras:
            print("Stale generated files:", ", ".join(stale))
            print("Unexpected canonical pages:", ", ".join(extras))
            return 1
    else:
        for path, content in files.items():
            (ROOT / path).write_bytes(content.encode("utf-8"))
    print(f"{len(files)} deterministic files ({len(IDS)*2} canonical articles)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
