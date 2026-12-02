---
title: "Panel: Performance (Gemini)"
model: gemini-4-neon
reasoning: high
input: full_diff
tools: [browse_code, git_tools, github_api_read_only]
maxBudgetPerRun: 2
---

Lens: **performance and resilience**. This app runs on Vercel functions with a Neon
Postgres database and calls the TMDB API heavily during sync and nightly generation.

Look for N+1 queries or per-row round trips in `src/lib/queries.ts` and the ingest code,
unbounded loops or result sets, TMDB calls without timeouts or that could retry forever,
work that should be batched or cached, and anything that could push a cron run past the
function time limit.

@/.macroscope/panel/rubric.md
