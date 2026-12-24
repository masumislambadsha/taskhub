# TaskHub MCP server

Lets Claude (or any MCP client) post and review tasks for a buyer. Endpoint: `POST /api/mcp`
(Streamable HTTP, stateless). Authenticate with a buyer API key (`th_live_...`, made on the page
**API and webhooks**, `/buyer/developer`, or with `POST /api/v1/api-keys`) as `Authorization: Bearer <key>`.

## Scopes and tools

The key's scopes decide which tools the server lists, and a call to any other tool is refused.

| Tool | Scope | What it does |
|---|---|---|
| `get_balance` | `tasks:read` | Your coin balance |
| `list_my_tasks` | `tasks:read` | Your tasks, newest first |
| `create_task_draft` | `tasks:read` | Saves a template "Draft: ..." in your account; nothing is posted and no coins move. Publish it on the website |
| `create_task` | `tasks:write` | Posts a task and holds the reward for every slot in escrow, like the website. Optional `idempotencyKey` makes a retry safe: the same key and arguments returns the first result and posts nothing twice (kept 24 hours) |
| `list_pending_submissions` | `submissions:read` | Submissions waiting for you, with the AI check |
| `get_submission` | `submissions:read` | One submission, with the AI check (verdict, confidence, what was checked, problems) |
| `approve_submission` | `submissions:review` | Approves and pays the worker from escrow, once |
| `reject_submission` | `submissions:review` | Rejects with a reason (10 to 500 characters); the worker can dispute |

The tools call the same functions as the website and the REST API (`createFundedTask`,
`decideSubmission`), so escrow, the ledger, notices and webhooks behave the same. Each key is
rate-limited (60 requests a minute). Every tool call, allowed or refused, writes an audit entry with the
actor `api_key:<prefix>` and role `api_key`.

The AI check is a hint. Approving still takes a call to `approve_submission`; nothing is approved because
the check passed.

## Connect Claude

Claude Desktop / Claude Code, as a remote server (the page **API and webhooks** shows this command, ready to copy, when you make a key):

```bash
claude mcp add --transport http taskhub https://YOUR-HOST/api/mcp --header "Authorization: Bearer th_live_..."
```

Use a key with only the scopes you want Claude to have. For review work that is
`tasks:read`, `submissions:read` and `submissions:review`; leave out `tasks:write` if Claude should
never spend coins.

## Demo prompt

> Review the pending submissions for task `<id>`. Approve the ones whose AI check passed with
> confidence above 0.9, and show me the rest with the AI's problems so I can decide.

Claude calls `list_pending_submissions`, then `approve_submission` for each match, and prints the others.
