# Picture libraries reference

- **What it is:** Two free libraries of openly licensed pictures, each searchable over the web without a key: Wikimedia Commons and Openverse.
- **Why we use it:** `images.py` searches both for candidate pictures; Claude then looks at them and picks one.
- **Version checked:** request and answer formats checked on 2026-12-13 against Openverse's source code and a working open-source Wikimedia client. Not called live from the build environment.
- **Install:** none
- **Official docs:** https://www.mediawiki.org/wiki/API:Imageinfo, https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits, https://api.openverse.org/v1/

## What we use

| Request | What it does | Used in |
|---|---|---|
| `GET https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=<words> filetype:bitmap&prop=imageinfo&iiprop=url\|extmetadata&iiurlwidth=500&format=json&formatversion=2` | Searches Commons files. Each hit in `query.pages` has `title`, `index` (its rank) and `imageinfo[0]` with `thumburl` (a 500px picture), `descriptionurl` (its page) and `extmetadata` (`Artist`, `LicenseShortName`). | `images._commons_url`, `images._parse_commons` |
| `GET https://api.openverse.org/v1/images/?q=<words>&page_size=6` | Searches Openverse. Each item in `results` has `title`, `thumbnail`, `foreign_landing_url`, `creator`, `license`, `license_version`. | `images._openverse_url`, `images._parse_openverse` |

## Minimal example

```python
import images

for candidate in images.search_images("red apple fruit"):
    print(candidate["title"], candidate["url"], candidate["credit"])
```

## Gotchas

- **Wikimedia wants to know who is calling.** Requests must carry a `User-Agent` with the app's name and a contact. Put your email in `settings.py` (`CONTACT`). Identified apps get about 200 requests a minute; unidentified ones about 10.
- **Ask Wikimedia for standard picture widths.** 500 is one of them; odd sizes are rate limited much harder.
- **Openverse is stingy without an account.** Its source code sets the default for anonymous use at 5 searches an hour and 100 a day. Past that it answers 429, and `images.py` carries on with Wikimedia alone. The same source gives registered apps 100 a minute; registering a free Openverse key is not built yet.
- **Keep the credit.** The pictures are free to use on condition that the author and licence are shown. Every card stores them and shows them under the picture.
- When Commons finds nothing, its answer has no `query` key at all, so the parser must not assume it.
