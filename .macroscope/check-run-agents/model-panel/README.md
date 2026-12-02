# Model panel

Macroscope Check Run Agents that review each PR with a panel of models from different
providers, then reconcile their findings into one verdict. Macroscope ignores `README.md`
files, so this file never runs as a check.

| Check | Model | Lens | Input |
| --- | --- | --- | --- |
| Panel: Correctness (Claude) | `claude-sonnet-5-5` | Logic bugs | `full_diff` |
| Panel: Security (GPT) | `gpt-6-2-sol` | Auth, injection, secrets | `full_diff` |
| Panel: Performance (Gemini) | `gemini-4-neon` | Queries, TMDB calls, cron time | `full_diff` |
| Panel: Tests (Kimi) | `kimi-k3-1-pro` | Coverage of changed behavior | `full_diff` |
| Panel: Per-function (DeepSeek) | `deepseek-v4-1-flash` | Function contracts | `code_object`, one agent per changed function |
| Panel Verdict | `claude-opus-5-5` | Merges, verifies, and posts confirmed findings | `full_diff`, `waitsFor` all five |

All five seats import the shared output format from `.macroscope/panel/rubric.md`.
The rubric sits outside `check-run-agents/` so Macroscope doesn't run it as a check.
Only the verdict check posts comments and can fail the PR, and it fails only on a
confirmed high-severity finding.

## Demo

1. Open or push to any PR. The five seats start in parallel in the Checks tab, and the
   DeepSeek seat fans out into one sub-agent per changed function.
2. Panel Verdict shows as waiting until every seat finishes, then posts inline
   comments naming which models agreed. Its summary includes a disagreement table.
3. To rerun one seat, comment `@macroscope-app run Panel: Security (GPT)`.
4. To swap a model, edit `model:` in that seat's file. The PR that makes the change
   runs the new model right away.

Budgets cap each run at a few dollars (`maxBudgetPerRun`, or `maxBudgetPerPR` for the
`code_object` seat).
