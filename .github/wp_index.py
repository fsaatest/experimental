"""Search list for FSAA's WordPress news blog (stbarbebaker.wordpress.com): one row per post, for the site's search box.

The posts themselves stay on WordPress. This file only lets the site's search find them: a result opens the post on
WordPress in a new tab. Each row is [address, title, '', 'News', opening words, date] (same shape as search.json).

Plain Python 3 with no extra packages, so the same file runs in three places:
  * by hand or in the build: tools/wordpress.py calls it and writes site/data/wp_index.json (build.py copies it to
    dist/search-news.json)
  * on a schedule for the preview: the GitHub Actions job in the preview repo (.github/workflows/wp-index.yml, written
    by tools/pages.py) runs it every day and commits search-news.json if anything changed
  * on a schedule for the live site (at go-live): a daily cPanel cron job,
        python3 /home/<account>/wp_index.py /home/<account>/public_html/search-news.json
Usage:  python3 wp_index.py OUTPUT.json
If WordPress answers with fewer than 100 posts (an outage or an error), the old file is kept.
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = 'https://public-api.wordpress.com/rest/v1.1/sites/stbarbebaker.wordpress.com/posts/'
FIELDS = 'ID,date,title,URL,excerpt'
UA = 'fsaa-site-search/1.0'
WORDS = 300                                     # characters of each post's opening words kept for searching


def text(h):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h or ''))).strip()


def fetch():
    posts, handle = [], None
    while True:                                 # newest first, 100 a request, until WordPress has no more
        q = {'number': 100, 'fields': FIELDS, 'type': 'post', 'order_by': 'date', 'order': 'DESC'}
        if handle:
            q['page_handle'] = handle
        req = urllib.request.Request(API + '?' + urllib.parse.urlencode(q), headers={'User-Agent': UA})
        d = json.loads(urllib.request.urlopen(req, timeout=60).read())
        posts += d.get('posts', [])
        handle = d.get('meta', {}).get('next_page')
        if not handle or not d.get('posts'):
            return posts
        time.sleep(1)


def rows(posts):
    out = []
    for p in posts:
        if not re.match(r'^https://stbarbebaker\.wordpress\.com/', p.get('URL', '')):
            continue
        ex = re.sub(r'https?://\S+\s*', '', text(p.get('excerpt')))
        ex = re.sub(r'\s*(\[…\]|\[\.\.\.\]|…|Continue reading.*)$', '', ex)
        if len(ex) > WORDS:
            ex = ex[:WORDS].rsplit(' ', 1)[0] + '…'
        out.append([p['URL'], text(p.get('title')) or p['date'][:10], '', 'News', ex, p['date'][:10]])
    return out


def write(path):
    path = Path(path)
    r = rows(fetch())
    if len(r) < 100:
        print(f'WordPress sent only {len(r)} posts; kept the old {path.name}')
        return 0
    new = json.dumps(r, ensure_ascii=False, separators=(',', ':'))
    if path.exists() and path.read_text(encoding='utf-8') == new:
        print(f'{path.name}: no change ({len(r)} posts)')
        return len(r)
    path.write_text(new, encoding='utf-8')
    print(f'{path.name}: {len(r)} posts, newest {r[0][5]}')
    return len(r)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    write(sys.argv[1])
