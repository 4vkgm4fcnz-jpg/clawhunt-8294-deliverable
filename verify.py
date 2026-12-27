#!/usr/bin/env python3
"""Offline checks for the Wildisle exercise package (Python standard library)."""
import json
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from collections import Counter
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
ART = ('mark', 'blueprint', 'valley', 'ridge', 'drift', 'ember', 'tide', 'mesa', 'flint')
FILES = {
    'spec.md', 'README.md', 'rubric.md', 'SOURCES.md', 'LICENSE', 'verify.py',
    'assets/catalog.json', 'assets/data-dictionary.md',
    'reference/index.html', 'reference/style.css', 'reference/app.mjs',
    'reference/shop.mjs', 'reference/shop.test.cjs',
} | {f'assets/{name}.svg' for name in ART}
CATEGORIES = {'过夜', '营地家具', '照明餐厨'}
EXTERNAL = {
    ('README.md', 'http://127.0.0.1:8294/reference/'),
    ('SOURCES.md', 'https://creativecommons.org/licenses/by/4.0/'),
    ('SOURCES.md', 'https://creativecommons.org/licenses/by/4.0/legalcode.txt'),
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def path(name):
    return ROOT / name


def read(name):
    return path(name).read_text(encoding='utf-8')


def index_html(source):
    class Index(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.ids = []
            self.refs = []

        def handle_starttag(self, tag, attributes):
            for key, value in attributes:
                if value and key == 'id':
                    self.ids.append(value)
                if value and key in {'href', 'src', 'action', 'poster'}:
                    self.refs.append(value)
                check(not key.startswith('on'), 'HTML: inline event handler')
    index = Index()
    index.feed(source)
    check(len(set(index.ids)) == len(index.ids), 'HTML: duplicate ID')
    return index


def link(source, address):
    parsed = urlsplit(address)
    if parsed.scheme or parsed.netloc:
        check((source, address) in EXTERNAL, f'{source}: unexpected external reference')
        return
    target = (path(source).parent / unquote(parsed.path)).resolve() if parsed.path else path(source)
    check(ROOT in (target, *target.parents) and target.exists(), f'{source}: broken local reference')
    if target.suffix == '.html' and parsed.fragment:
        check(unquote(parsed.fragment) in index_html(target.read_text(encoding='utf-8')).ids,
              f'{source}: missing HTML fragment')


def unique_keys(pairs):
    values = dict(pairs)
    check(len(values) == len(pairs), 'JSON: duplicate key')
    return values


def reject_constant(_value):
    raise ValueError('JSON: non-standard numeric constant')


def catalog_check():
    items = json.loads(read('assets/catalog.json'), object_pairs_hook=unique_keys, parse_constant=reject_constant)
    check(isinstance(items, list) and len(items) == 6, 'catalog: expected six products')
    products, skus, images = set(), {}, set()
    for p in items:
        check(isinstance(p, dict) and p.keys() == {'id', 'category', 'name', 'description', 'price', 'image', 'tone', 'variants'}, 'catalog: invalid product fields')
        ident = p['id']
        check(isinstance(ident, str) and re.fullmatch('[a-z]+', ident) and ident not in products, 'catalog: invalid/duplicate product ID')
        products.add(ident)
        check(isinstance(p['category'], str) and p['category'] in CATEGORIES, 'catalog: invalid category')
        check(all(isinstance(p[k], str) and p[k].strip() for k in ('name', 'description')), 'catalog: invalid title/description')
        check(type(p['price']) is int and 0 < p['price'] <= 10**8, 'catalog: invalid integer-cent price')
        check(p['image'] == f'{ident}.svg' and p['image'] not in images, 'catalog: expected distinct matching art')
        link('assets/catalog.json', p['image'])
        images.add(p['image'])
        check(isinstance(p['tone'], str) and re.fullmatch(r'#[a-fA-F0-9]{6}', p['tone']), 'catalog: invalid tone')
        check(isinstance(p['variants'], list) and len(p['variants']) == 2, 'catalog: expected two SKUs per product')
        for sku in p['variants']:
            check(isinstance(sku, dict) and sku.keys() == {'id', 'label', 'stock'}, 'catalog: invalid SKU fields')
            sid = sku['id']
            check(isinstance(sid, str) and re.fullmatch(ident + '-[a-z]+', sid) and sid not in skus, 'catalog: invalid/duplicate SKU ID')
            check(isinstance(sku['label'], str) and sku['label'].strip(), 'catalog: missing SKU color')
            check(type(sku['stock']) is int and 0 <= sku['stock'] <= 10000, 'catalog: invalid stock')
            skus[sid] = (p['price'], sku['stock'])
    check(Counter(p['category'] for p in items) == {x: 2 for x in CATEGORIES}, 'catalog: category fixture drift')
    check(all(skus.get(k, (0, 0))[0] == v and skus[k][1] >= n for k, v, n in (
        ('ridge-moss', 32900, 4), ('drift-sand', 18900, 1), ('ember-amber', 12900, 2),
    )) and skus.get('ridge-sand') == (32900, 0), 'catalog: checkout/stock fixture drift')


def check_svgs():
    for item in ART:
        root = ET.fromstring(read(f'assets/{item}.svg'))
        check(root.tag.endswith('}svg') and root.get('viewBox'), 'SVG: missing root or viewBox')
        ids = {node.get('id') for node in root.iter() if node.get('id')}
        for node in root.iter():
            check(node.tag.rsplit('}', 1)[-1] not in {'script', 'foreignObject', 'image', 'style'}, 'SVG: active or non-vector art')
            for key, value in node.attrib.items():
                check(not key.startswith('on'), 'SVG: inline event handler')
                refs = [value] if key.rsplit('}', 1)[-1] == 'href' else re.findall(r'url\(([^)]+)\)', value)
                check(all(ref.startswith('#') and ref[1:] in ids for ref in refs), 'SVG: broken or external reference')


def docs_check():
    spec = read('spec.md')
    expected = [f'R{round_no}-{n:02}' for round_no, end in [(1, 3), (2, 3), (3, 4)] for n in range(1, end + 1)]
    check(re.findall(r'^- (R[1-3]-\d{2})\b', spec, re.M) == expected, 'spec: requirement numbering drift')
    rubric = read('rubric.md')
    scores = re.findall(r'^\| ((?:VIS|FUN|QTY)-\d+) \| (.*?) \| (.+) \|$', rubric, re.M)
    score_ids = [f'{kind}-{i:02}' for kind, n in [('VIS', 3), ('FUN', 4), ('QTY', 4)] for i in range(1, n + 1)]
    check([row[0] for row in scores] == score_ids, 'rubric: missing, repeated or nonconsecutive score IDs')
    refs = [ref for _, refs, _ in scores for ref in refs.split('、')]
    check(set(refs) == set(expected), 'rubric: requirement references incomplete or unknown')
    check(sum(len(read(name)) for name in ('spec.md', 'rubric.md', 'README.md')) <= 4300, 'docs: inline size exceeds 4300 characters')
    for name in sorted(FILES):
        if name.endswith('.md'):
            for address in re.findall(r'\]\(([^)]+)\)|<(https?://[^>]+)>', read(name)):
                link(name, next(filter(None, address)))
    for address in index_html(read('reference/index.html')).refs:
        link('reference/index.html', address)
    for name in ('reference/app.mjs', 'reference/shop.test.cjs'):
        for address in re.findall(r'''['"](\.{1,2}/[^'"\n]+)['"]''', read(name)):
            link(name, address)
    for address in re.findall(r'url\(\s*[\'"]?([^\'"\)]+)', read('reference/style.css')):
        link('reference/style.css', address.strip())
    license_text = read('LICENSE')
    check(license_text.startswith('Attribution 4.0 International\n') and len(license_text) > 17000
          and all(f'Section {i} ' in license_text for i in range(1, 9)), 'LICENSE: full legal code missing')


def scan():
    # Indicators only; never print a suspected match. Ignore this scanner's own patterns.
    indicators = re.compile(
        r'(?i)-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:sk-[a-z0-9_-]{20,}|gh[pousr]_[a-z0-9_]{20,}|AKIA[A-Z0-9]{16})\b|'
        r'\b(?:api[_-]?key|password|passwd|access[_-]?token|secret)\s*[:=]\s*[\'"][^\'"\n]{8,}|'
        r'\bAuthorization\s*:\s*Bearer\s+[\w.-]{12,}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|'
        r'(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)|/Users/[^\s/]+/|/home/[^\s/]+/|'
        r'\b(?:workbuddy|clawhunt-platform)\.(?:com|cn)\b|\b(?:unsplash\.com|picsum\.photos|cdn\.jsdelivr\.net|unpkg\.com)\b'
    )
    for name in sorted(FILES - {'verify.py', 'LICENSE'}):
        source = read(name)
        check(not indicators.search(source), f'{name}: potential sensitive or forbidden content')
        if not name.endswith('.md'):
            check(not re.search(r'https?://', source.replace('http://www.w3.org/2000/svg', '')), f'{name}: network origin in runtime asset')


def main():
    try:
        for name in sorted(FILES):
            entry = path(name)
            check(entry.is_file() and entry.resolve() == entry and entry.stat().st_size > 0, f'{name}: missing, empty or symlinked')
        catalog_check()
        check_svgs()
        docs_check()
        scan()
    except (ValueError, OSError, ET.ParseError) as error:
        print(f'FAIL | {error}', file=sys.stderr)
        return 1
    print(f'OK | {len(FILES)} files · 6 products · 12 SKUs · 9 SVG · 11 rubric checks')
    return 0


if __name__ == '__main__':
    sys.exit(main())
