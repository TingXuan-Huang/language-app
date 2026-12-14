# urllib and concurrent.futures reference

- **What it is:** Python's built-in tools for fetching web addresses (`urllib`) and for doing several things at once (`concurrent.futures`).
- **Why we use it:** `images.py` asks the two photo libraries for pictures and downloads the candidates. The standard library is enough for a handful of GET requests, so no extra package is needed.
- **Version checked:** the modules shipped with Python 3.13 (standard library, nothing to install)
- **Install:** none
- **Official docs:** https://docs.python.org/3/library/urllib.request.html and https://docs.python.org/3/library/concurrent.futures.html

## What we use

| Function / class | What it does | Used in |
|---|---|---|
| `urllib.parse.urlencode(dict) -> str` | Turns a dict into the `a=1&b=2` part of an address, escaping spaces and symbols. | `images` |
| `urllib.request.Request(url, headers={...})` | Describes a request, here with our `User-Agent`. | `images` |
| `urllib.request.urlopen(request, timeout=15)` | Sends it. Use with `with ... as response:` and `response.read()` for the bytes. | `images` |
| `urllib.error.URLError`, `urllib.error.HTTPError` | Raised when the site cannot be reached, or answers with an error such as 429 (too many requests). `HTTPError` is a kind of `URLError`. | `images` |
| `ThreadPoolExecutor(max_workers=4)` with `pool.map(function, items)` | Runs the function for several items at the same time and returns the results in order. | `images` |

## Minimal example

```python
import json
import urllib.parse
import urllib.request

address = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "format": "json", "meta": "siteinfo"})
request = urllib.request.Request(address, headers={"User-Agent": "MyApp/0.1 (me@example.com)"})
with urllib.request.urlopen(request, timeout=15) as response:
    print(json.loads(response.read())["query"]["general"]["sitename"])
```

## Gotchas

- `urlopen` also opens `file://` addresses. `images.download` refuses anything that does not start with `https://`.
- Always set a `timeout`, or a stuck connection waits forever.
- Without a `User-Agent` that names the app and a contact, Wikimedia refuses or slows requests.
