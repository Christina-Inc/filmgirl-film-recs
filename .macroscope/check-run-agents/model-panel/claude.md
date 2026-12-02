---
title: "Panel: Correctness (Claude)"
model: claude-sonnet-5-5
effort: medium
input: full_diff
tools: [browse_code, git_tools, github_api_read_only]
maxBudgetPerRun: 2
---

Lens: **correctness**. Look for logic errors in the changed code: off-by-one boundaries,
wrong comparisons, null and empty handling, async mistakes (missing `await`, unhandled
rejections), and behavior that contradicts the PR description.

This repo is a Next.js 16 film-recommendation app (`src/lib/recs`, `src/lib/ingest`,
`src/lib/tmdb.ts`, Drizzle schema in `src/db/schema.ts`). Check that every changed
function still matches how its callers use it.

@/.macroscope/panel/rubric.md
