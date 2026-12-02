---
title: "Panel: Tests (Kimi)"
model: kimi-k3-1-pro
reasoning: high
input: full_diff
ignoreTests: false
tools: [browse_code, git_tools, github_api_read_only]
maxBudgetPerRun: 1
---

Lens: **test coverage**. Tests live in `tests/` and run with Vitest. For each behavior the
PR adds or changes, check whether a test exercises it, including the boundaries and
failure paths. Report a missing or weak test only when you can name the concrete input
that would expose a bug. Also flag tests that assert the wrong thing, or that pass
regardless of the code under test.

@/.macroscope/panel/rubric.md
