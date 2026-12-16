# flask reference

- **What it is:** A small Python web framework.
- **Why we use it:** `server.py` serves the page and answers its requests with JSON. Flask saves us from writing request parsing and file serving by hand.
- **Version checked:** 3.1.3
- **Install:** `pip install flask`
- **Official docs:** https://flask.palletsprojects.com/

## What we use

| Function / class | What it does | Used in |
|---|---|---|
| `Flask(__name__, static_folder=..., static_url_path="")` | Creates the app and serves the files in `imagier/static/` from the site root. | `server` |
| `@app.get(path)`, `@app.post(path)`, `@app.delete(path)` | Connects a web address to a Python function. `<int:card_id>` in the path becomes a function argument. | `server` |
| `request.json` | The JSON body the page sent, as a dict. | `server` |
| `request.args.get(name, default, type=int)` | A value from the address after `?`, converted to a number. | `server` |
| `jsonify(value)` | Turns a list or dict into a JSON answer. Returning a plain dict does the same. | `server` |
| `return {...}, 422` | Answers with JSON and a status code other than 200. | `server` |
| `send_from_directory(folder, name)` | Sends a file from a folder, refusing names that try to leave it. | `server` |
| `app.logger.exception(message)` | Prints an error with its traceback in the terminal. | `server` |
| `app.test_client()` | Calls the routes without starting a server. | `tests/test_server.py` |
| `app.run(port=...)` | Starts the built-in server, reachable from this computer only. | `server` |

## Minimal example

```python
from flask import Flask, request

app = Flask(__name__)

@app.post("/api/double")
def double():
    return {"result": request.json["number"] * 2}

app.run(port=8321)
```

## Gotchas

- The built-in server is for one person on their own computer. It warns about this on start; that is expected here.
- `request.json` only works when the page sends the header `Content-Type: application/json` (our `imagier/static/api.js` does).
- Port 5000, Flask's default, is taken by AirPlay on recent Macs. We use 8321 (see `imagier/settings.py`).
- After editing a `.py` file, stop the server with Ctrl+C and start it again. Edits to files in `imagier/static/` only need a page reload.
