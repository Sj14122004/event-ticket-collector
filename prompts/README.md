# AI chat history

This project was built with **Claude Code** (Anthropic's CLI, model Claude Opus 5.5) running in VS Code. These files hold the full chat log from that work. Apart from the redactions listed below, nothing has been edited.

## Files

| File | What it is |
|---|---|
| `claude-code/session-1c27a23f.part1.jsonl` … `part3.jsonl` | The Claude Code session, in order |
| `claude-code/compaction-calls.jsonl` | Calls Claude Code made to summarise the conversation when it got too long |

The session is one file cut into parts at line breaks. GitHub refuses files over 100 MB, so it could not be committed whole. Join the parts to get the original file back:

```sh
cat claude-code/session-1c27a23f.part*.jsonl > session.jsonl
```

Each line is one JSON record:
- `"type": "user"`: my prompts, and tool results sent back to the model.
- `"type": "assistant"`: the model's replies and tool calls.
- Other types are Claude Code bookkeeping, for example `api-request-blob`, a raw copy of a request.

## Redactions

Only credentials were removed:

- Secret values were replaced with `[REDACTED]`: the Google OAuth client secret, the Cloudflare Turnstile secret, the JWT secret, the database password and two session tokens.
- Two screenshots I pasted showed deployment credentials (Render environment variables and a database URL). Each one was replaced with a text note.

Public values are kept: the Google client ID, the Turnstile site key and the deployed URLs.
