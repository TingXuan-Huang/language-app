# anthropic reference

- **What it is:** Anthropic's official Python client for the Claude API.
- **Why we use it:** `card_agent.py` asks Claude to write each word card and pick its picture; `coach.py` asks it to explain pronunciation mistakes.
- **Version checked:** 2.20.0 (read from the installed package, and against the docs pages below on 2026-12-13)
- **Install:** `pip install anthropic`
- **Official docs:** https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python and https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls

## What we use

| Function / class | What it does | Used in |
|---|---|---|
| `anthropic.Anthropic() -> client` | Creates the client. With no arguments it reads the key from the `ANTHROPIC_API_KEY` environment variable. | `card_agent`, `coach` |
| `client.messages.create(model, max_tokens, system, messages, tools=..., output_config=...) -> Message` | Sends the conversation so far and returns Claude's reply. | `card_agent`, `coach` |
| `reply.content` | The reply as a list of blocks. Each has a `type`: `text` (with `.text`), `tool_use` (with `.id`, `.name`, `.input`) or `thinking`. | `card_agent`, `coach` |
| `tools=[{"name", "description", "input_schema"}]` | Describes the tools Claude may call. `input_schema` is a JSON Schema for the tool's input. | `card_prompt` |
| `{"type": "tool_result", "tool_use_id", "content", "is_error"}` | Our answer to one tool call, sent inside the next `user` message. `content` is text, or a list of `text` and `image` blocks. | `card_agent` |
| `{"type": "image", "source": {"type": "base64", "media_type", "data"}}` | A picture for Claude to look at. | `card_agent` |
| `output_config={"effort": "low" \| "medium" \| "high"}` | How hard Claude works on the request. Lower is faster and cheaper. | `card_agent`, `coach` |
| `anthropic.AuthenticationError`, `anthropic.APIConnectionError` | Raised for a wrong key and for no connection. | `server` |

## Minimal example

```python
import anthropic

client = anthropic.Anthropic()  # needs ANTHROPIC_API_KEY
reply = client.messages.create(
    model="claude-sonnet-5-5",
    max_tokens=2000,
    messages=[{"role": "user", "content": "Say hello in French."}],
    output_config={"effort": "low"},
)
print("".join(block.text for block in reply.content if block.type == "text"))
```

## Gotchas

- **Send Claude's reply back unchanged.** In a tool loop, append `{"role": "assistant", "content": reply.content}` exactly as received. It can contain `thinking` blocks that Claude needs to continue, and the API rejects a request in which they were edited.
- **Tool results go first.** In the `user` message that answers tool calls, the `tool_result` blocks must come before any other text, and every tool call needs one.
- **Thinking is on by default on Claude Sonnet 5.5, and it is billed.** Thinking counts as output tokens and counts toward `max_tokens`, so leave room (we use 8000 for a card). Lower `effort` to spend less.
- **Do not send `thinking={"type": "disabled"}` or a forced `tool_choice` to Sonnet 5.5.** Both are rejected with a 400 error. We send neither, and tell Claude in the instructions which tool to finish with.
- **Large `max_tokens` needs streaming.** Without streaming, the client refuses requests whose `max_tokens` is above about 21,000.
- The key is read from the environment. Never write it into a file in this folder.
