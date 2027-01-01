"""Regression tests for exact source preservation and static discoverability."""
import hashlib
import json
import re
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from html.parser import HTMLParser
from urllib.parse import urlsplit, urljoin
from xml.etree import ElementTree as ET

from build_catalogue import ROOT, IDS, LANGS, directory, extract, generated, canonical, base, versioned_rear_cover_css


class Page(HTMLParser):
    def __init__(self, src):
        super().__init__()
        self.ids = []
        self.hrefs = []
        self.links = []
        self.canonical = []
        self.alt = {}
        self.robots = []
        self.descriptions = []
        self.h1 = 0
        self.footer = 0
        self.lang = None
        self.feed(src)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "html":
            self.lang = attrs.get("lang")
        if tag == "a":
            self.hrefs.append(attrs.get("href"))
            self.links.append(attrs)
        if tag == "link":
            if attrs.get("rel") == "canonical":
                self.canonical.append(attrs.get("href"))
            if attrs.get("rel") == "alternate":
                self.alt[attrs.get("hreflang")] = attrs.get("href")
        if tag == "meta":
            if attrs.get("name") == "robots":
                self.robots.append(attrs.get("content"))
            if attrs.get("name") == "description":
                self.descriptions.append(attrs.get("content"))
        if tag == "h1":
            self.h1 += 1
        if tag == "footer" and attrs.get("class") == "ecosystem-footer":
            self.footer += 1


class CatalogueBuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = generated(ROOT)
        cls.corpora = {
            lang: extract((ROOT / directory(lang) / "corpus.html").read_text(encoding="utf-8"), lang)
            for lang in LANGS
        }

    def test_static_notebook_links_all_entries_and_preserves_old_routes(self):
        for lang in LANGS:
            shell = self.files[directory(lang) / "index.html"]
            page = Page(shell)
            self.assertLess(len(shell.encode()), 100_000)
            self.assertEqual(page.canonical, [base(lang)])
            self.assertEqual(page.lang, lang)
            self.assertFalse(page.robots)
            self.assertIn('data-corpus-source="corpus.html"', shell)
            self.assertNotIn('<details id="cr-', shell)
            self.assertEqual(page.footer, 1)
            for aid in IDS:
                self.assertIn(f"./cr-{aid}.html", page.hrefs)
                self.assertIn(f"cr-{aid}", page.ids)
                self.assertIn(f"list/cr-{aid}", page.ids)

    def test_machine_relations_point_to_complete_same_language_works(self):
        for lang in LANGS:
            page = self.files[directory(lang) / "index.html"]
            schema = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)[1])
            suffix = "_en" if lang == "en" else ""
            self.assertEqual(schema["relatedLink"], [
                "https://prostostone.github.io/mapobjections/" + ("en/" if lang == "en" else ""),
                *[f"https://prostostone.github.io/Monophenomenalism/{stem}{suffix}.html"
                  for stem in ("monophenomenalism", "model", "working_map")],
            ])

    def test_every_citation_is_an_exact_bibliography_link(self):
        for lang, data in self.corpora.items():
            heading = "Sources and references" if lang == "en" else "Источники и литература"
            for entry in data.entries:
                page = self.files[directory(lang) / f"cr-{entry.id}.html"]
                schema = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)[1])
                rendered_bibliography = page.split(f"<h3>{heading}</h3>", 1)[1].split("</article>", 1)[0]
                expected = list(dict.fromkeys(
                    urljoin(canonical(lang, entry.id), href)
                    for href in Page(rendered_bibliography).hrefs
                ))
                self.assertTrue(expected)
                self.assertEqual(schema["citation"], [
                    {"@type": "CreativeWork", "url": href} for href in expected
                ])

    def test_notebook_asset_versions_match_current_content(self):
        for lang in LANGS:
            page = self.files[directory(lang) / "index.html"]
            for asset in ("catalog.js", "catalog.css", "rear-cover.css"):
                digest = hashlib.sha256((ROOT / asset).read_bytes()).hexdigest()[:12]
                self.assertEqual(re.findall(re.escape(asset) + r'\?v=([^"]+)', page), [digest])

    def test_rear_cover_cache_versions_follow_css_and_image(self):
        css = self.files[Path("rear-cover.css")]
        image_digest = hashlib.sha256((ROOT / "rear-cover.webp").read_bytes()).hexdigest()[:12]
        self.assertEqual(re.findall(r'rear-cover\.webp\?v=([^"]+)', css), [image_digest])
        self.assertEqual(css, (ROOT / "rear-cover.css").read_text(encoding="utf-8"))
        for lang in LANGS:
            for aid in IDS:
                self.assertNotIn("rear-cover.css", self.files[directory(lang) / f"cr-{aid}.html"])
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "rear-cover.css").write_text(css, encoding="utf-8")
            # Arbitrary bytes suffice to exercise hashing; no image rendering.
            (root / "rear-cover.webp").write_bytes(b"replacement content")
            refreshed = versioned_rear_cover_css(root)
            digest = hashlib.sha256(b"replacement content").hexdigest()[:12]
            self.assertEqual(refreshed, css.replace(f"?v={image_digest}", f"?v={digest}"))
            self.assertNotEqual(hashlib.sha256(refreshed.encode()).digest(), hashlib.sha256(css.encode()).digest())
            (root / "rear-cover.css").write_text(refreshed, encoding="utf-8")
            self.assertEqual(versioned_rear_cover_css(root), refreshed)

    def test_noindex_authoritative_sources(self):
        for lang, data in self.corpora.items():
            self.assertIn('data-catalogue-source="1"', data.source[:1024])
            self.assertIn('content="noindex,follow"', data.source[:1024])
            self.assertEqual(Page(data.source).robots, ["noindex,follow"])
            self.assertEqual(len(data.entries), 204)

    def test_every_article_has_exact_source_body_and_reciprocal_metadata(self):
        for lang, data in self.corpora.items():
            for entry in data.entries:
                page = self.files[directory(lang) / f"cr-{entry.id}.html"]
                parsed = Page(page)
                self.assertLess(len(page.encode()), 200_000)
                self.assertEqual(parsed.lang, lang)
                self.assertEqual(parsed.h1, 1)
                self.assertEqual(parsed.footer, 1)
                self.assertEqual(parsed.canonical, [canonical(lang, entry.id)])
                self.assertEqual(parsed.alt, {
                    "ru": canonical("ru", entry.id), "en": canonical("en", entry.id),
                    "x-default": canonical("ru", entry.id)
                })
                self.assertEqual(len(parsed.descriptions), 1)
                self.assertTrue(parsed.descriptions[0])
                self.assertFalse(parsed.robots)
                self.assertEqual(len(parsed.ids), len(set(parsed.ids)))
                self.assertIn(f"./#list/cr-{entry.id}", parsed.hrefs)
                actual = re.search(r'<article id="cr-\d{3}">\n(.*?)\n</article>', page, re.S)[1]
                reversed_body = re.sub(r'href="\./cr-(\d{3})\.html"', r'href="#cr-\1"', actual)
                reversed_body = reversed_body.replace(' target="_blank" rel="noopener noreferrer"', "")
                self.assertEqual(reversed_body, entry.body)
                actual_links = Page(actual).links
                source_links = Page(entry.body).links
                self.assertEqual(len(actual_links), len(source_links))
                for link, src in zip(actual_links, source_links):
                    href = src["href"]
                    url = urlsplit(href)
                    external = url.scheme in ("http", "https") and not (
                        url.scheme == "https" and url.hostname == "prostostone.github.io" and url.port in (None, 443)
                    )
                    if external:
                        self.assertEqual(link, dict(src, target="_blank", rel="noopener noreferrer"))
                    elif href.startswith("#cr-"):
                        self.assertEqual(link, dict(src, href="./" + href[1:] + ".html"))
                    else:
                        self.assertEqual(link, src)
                for asset in ("catalog.css", "article.css"):
                    digest = hashlib.sha256((ROOT / asset).read_bytes()).hexdigest()[:12]
                    self.assertEqual(re.findall(re.escape(asset) + r'\?v=([^"]+)', page), [digest])

                for target in re.findall(r'href="\./cr-(\d{3})\.html"', actual):
                    self.assertIn(target, IDS)
                schema = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)[1])
                self.assertEqual(schema["url"], canonical(lang, entry.id))
                self.assertEqual(schema["headline"], entry.title)
                self.assertEqual(schema["inLanguage"], lang)
                self.assertNotIn("author", schema)

    def test_sitemap_exact(self):
        root = ET.fromstring(self.files[next(path for path in self.files if path.name == "sitemap.xml")])
        locs = [item.text for item in root.findall(".//{*}loc")]
        expected = {base(lang) for lang in LANGS} | {canonical(lang, aid) for lang in LANGS for aid in IDS}
        self.assertEqual(len(locs), 410)
        self.assertEqual(set(locs), expected)
        self.assertTrue(all(not urlsplit(loc).fragment and "corpus.html" not in loc for loc in locs))

    def test_pilot_matches_full_build(self):
        selected = {"001", "004", "193"}
        pilot = generated(ROOT, selected)
        for lang in LANGS:
            for aid in selected:
                path = directory(lang) / f"cr-{aid}.html"
                self.assertEqual(pilot[path], self.files[path])


if __name__ == "__main__":
    unittest.main()
