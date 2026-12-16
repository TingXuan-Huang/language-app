"""Picture search in two free, openly licensed photo libraries: Wikimedia Commons and Openverse.

Wikimedia Commons does most of the work. Openverse only allows a few anonymous
searches per hour, so it is used when it answers and skipped when it does not.
"""

import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from itertools import zip_longest

from imagier.settings import CONTACT

USER_AGENT = f"ImagierPrototype/0.1 (personal French-learning app; {CONTACT})"  # Wikimedia wants a name and a contact
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
OPENVERSE_API = "https://api.openverse.org/v1/images/"
PICTURE_WIDTH = 500  # a standard Wikimedia thumbnail size; odd sizes are rate limited harder
TIMEOUT_SECONDS = 15
MAX_PICTURE_BYTES = 3_000_000
EXTENSIONS = {"image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp"}


def search_images(query, limit=6):
    """Candidate pictures for a query, mixed from both libraries.

    Each candidate is a dict: title, url (a ~500px picture), page (where it comes from), credit.
    """
    commons = _search(_commons_url(query, limit), _parse_commons)
    openverse = _search(_openverse_url(query, limit), _parse_openverse)
    mixed = [candidate for pair in zip_longest(commons, openverse) for candidate in pair if candidate]
    return mixed[:limit]


def add_picture_data(candidates):
    """Download every candidate's picture at once; keep those that arrive as a usable image.

    Returns the kept candidates with two more keys: data (bytes) and type (e.g. "image/jpeg").
    """
    with ThreadPoolExecutor(max_workers=4) as pool:
        downloads = list(pool.map(_download_or_none, [candidate["url"] for candidate in candidates]))
    ready = []
    for candidate, data in zip(candidates, downloads):
        kind = image_type(data) if data else None
        if kind and len(data) <= MAX_PICTURE_BYTES:
            ready.append({**candidate, "data": data, "type": kind})
    return ready


def download(url):
    """Fetch a web address and return the raw bytes."""
    if not url.startswith("https://"):
        raise ValueError(f"Refusing to open a non-https address: {url[:60]}")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        return response.read()


def image_type(data):
    """The media type of picture bytes, or None if they are not JPEG, PNG, GIF or WebP."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"GIF8":
        return "image/gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def _search(url, parse):
    """One library's candidates, or [] when it is unreachable or rationing us (HTTP 429)."""
    try:
        return parse(json.loads(download(url)))
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        # TODO(prototype): after a 429, remember its Retry-After time instead of asking again next search.
        print(f"Picture search skipped ({urllib.parse.urlsplit(url).netloc}): {error}")
        return []


def _download_or_none(url):
    try:
        return download(url)
    except (urllib.error.URLError, TimeoutError, ValueError):
        return None


def _commons_url(query, limit):
    params = {
        "action": "query", "format": "json", "formatversion": "2",
        "generator": "search", "gsrsearch": f"{query} filetype:bitmap", "gsrnamespace": "6", "gsrlimit": limit,
        "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": PICTURE_WIDTH,
        "iiextmetadatafilter": "Artist|LicenseShortName",
    }
    return COMMONS_API + "?" + urllib.parse.urlencode(params)


def _parse_commons(data):
    pages = sorted(data.get("query", {}).get("pages", []), key=lambda page: page.get("index", 0))
    candidates = []
    for page in pages:
        info = (page.get("imageinfo") or [{}])[0]
        if not info.get("thumburl"):
            continue
        facts = info.get("extmetadata") or {}
        artist = _plain(facts.get("Artist", {}).get("value")) or "unknown author"
        licence = _plain(facts.get("LicenseShortName", {}).get("value")) or "see source page"
        candidates.append({
            "title": _plain(page.get("title", "").removeprefix("File:").rsplit(".", 1)[0]),
            "url": info["thumburl"],
            "page": info.get("descriptionurl", ""),
            "credit": f"{artist}, {licence}, via Wikimedia Commons",
        })
    return candidates


def _openverse_url(query, limit):
    return OPENVERSE_API + "?" + urllib.parse.urlencode({"q": query, "page_size": limit})


def _parse_openverse(data):
    candidates = []
    for item in data.get("results", []):
        if not item.get("thumbnail"):
            continue
        code = item.get("license") or ""
        licence = {"cc0": "CC0", "pdm": "Public domain"}.get(code, f"CC {code.upper()}")
        licence = f"{licence} {item.get('license_version') or ''}".strip()
        candidates.append({
            "title": _plain(item.get("title")),
            "url": item["thumbnail"],
            "page": item.get("foreign_landing_url") or "",
            "credit": f"{_plain(item.get('creator')) or 'unknown author'}, {licence}, via Openverse",
        })
    return candidates


def _plain(text):
    """Strip HTML tags and tidy spaces: Wikimedia returns author names as small HTML snippets."""
    text = html.unescape(re.sub(r"<[^>]+>", "", text or ""))
    return " ".join(text.split())[:100]


if __name__ == "__main__":
    import sys

    query = sys.argv[1] if len(sys.argv) > 1 else "red apple fruit"
    found = add_picture_data(search_images(query))
    print(f"{len(found)} usable pictures for {query!r}")
    for candidate in found:
        print(f"- {candidate['title'][:50]} | {candidate['type']} {len(candidate['data'])} bytes | {candidate['credit']}")
