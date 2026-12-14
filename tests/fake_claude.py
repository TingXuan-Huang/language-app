"""A stand-in for the Claude API, for tests: a local web server that plays scripted replies.

The real `anthropic` client talks to it over HTTP, so the tests exercise the same
request-building code that runs against the real API, and can inspect what was sent.
"""

import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

os.environ["NO_PROXY"] = "127.0.0.1,localhost"  # keep test traffic off any system proxy
BAD_KEY = "bad key"  # put this in the script to make the stand-in refuse the request like a wrong API key


def start(replies):
    """Serve `replies` one per request. A reply is a list of content blocks (see the helpers below).

    Returns (base_url, requests, stop): `requests` fills up with the JSON bodies received.
    """
    requests = []
    queue = list(replies)

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            requests.append(body)
            content = queue.pop(0) if queue else [{"type": "text", "text": "(the script has no more replies)"}]
            status, stop_reason = 200, None
            if isinstance(content, dict):  # {"content": [...], "stop_reason": "..."} sets the stop reason by hand
                content, stop_reason = content["content"], content["stop_reason"]
            if content == BAD_KEY:
                status = 401
                message = {"type": "error", "error": {"type": "authentication_error", "message": "invalid x-api-key"}}
            else:
                used_tool = any(block["type"] == "tool_use" for block in content)
                message = {
                    "id": f"msg_test_{len(requests)}", "type": "message", "role": "assistant", "model": body["model"],
                    "content": content, "stop_reason": stop_reason or ("tool_use" if used_tool else "end_turn"),
                    "stop_sequence": None,
                    "usage": {"input_tokens": 100, "output_tokens": 50},
                }
            data = json.dumps(message).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *args):  # keep test output quiet
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}", requests, server.shutdown


def tool_call(call_id, name, tool_input):
    return {"type": "tool_use", "id": call_id, "name": name, "input": tool_input}


def text(words):
    return {"type": "text", "text": words}


def thinking(signature):
    """What the API returns for hidden thinking: empty text plus a signature that must be sent back."""
    return {"type": "thinking", "thinking": "", "signature": signature}
