---
title: "Panel: Security (GPT)"
model: gpt-6-2-sol
reasoning: high
input: full_diff
tools: [browse_code, git_tools, github_api_read_only]
maxBudgetPerRun: 2
---

Lens: **security and trust boundaries**. In this app:

- Admin-only server actions in `src/app/actions.ts` must call `requireOwner()` from
  `src/lib/auth.ts` before touching data.
- Cron routes under `src/app/api/cron/` must verify `CRON_SECRET` via `src/lib/cron.ts`.
- `/recommend` accepts anonymous friend input; treat everything from it as untrusted,
  including when it later reaches Claude prompts in `src/lib/recs/rerank.ts`.
- `src/app/api/auth/dev-login` must stay unreachable in production.

Flag missing authorization, injection (SQL, prompt, HTML), secret or PII leakage in
responses or logs, and SSRF through user-controlled URLs.

@/.macroscope/panel/rubric.md
