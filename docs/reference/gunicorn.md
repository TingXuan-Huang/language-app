# gunicorn reference

- **What it is:** a web server that runs a Python web app for real traffic.
- **Why we use it:** online, the `Dockerfile` runs the app with gunicorn instead of Flask's
  built-in server, which is only meant for your own computer.
- **Version checked:** 27.0.1
- **Install:** `pip install gunicorn` (the Dockerfile does this; you don't need it locally)
- **Official docs:** https://docs.gunicorn.org/

## What we use

| Option | What it does | Used in |
|---|---|---|
| `gunicorn imagier.server:app` | Runs the Flask `app` found in `imagier/server.py` | `Dockerfile` |
| `--bind 0.0.0.0:${PORT}` | Listens on every network address, on the port the host gives | `Dockerfile` |
| `--workers 1` | One process, so one SQLite file has one writer | `Dockerfile` |
| `--threads 8` | Several requests at once, so the page stays usable while a card is being made | `Dockerfile` |
| `--timeout 180` | Waits up to 3 minutes for a request before restarting the worker | `Dockerfile` |

## Minimal example

```
IMAGIER_HOSTED=1 APP_PASSWORD=test PORT=8333 \
  gunicorn --bind 127.0.0.1:8333 --workers 1 --threads 8 --timeout 180 imagier.server:app
```

## Gotchas

- The default timeout is 30 seconds. Making a card can take longer, and gunicorn would then
  kill the request, so the Dockerfile raises it.
- gunicorn runs on macOS and Linux, not on Windows. On your own computer, use
  `python -m imagier` instead.
