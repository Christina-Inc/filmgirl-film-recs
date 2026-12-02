---
title: "Panel: Per-function (DeepSeek)"
model: deepseek-v4-1-flash
reasoning: high
input: code_object
tools: [browse_code, git_tools]
maxBudgetPerPR: 2
---

Lens: **per-function contract**. Macroscope runs one copy of this agent per changed
function or component (up to 20 in parallel), each on a fast open-weights model.

For your one code object: state what it promises (inputs, outputs, side effects), then
check that its body keeps that promise for every input its callers can pass. Report only
violations.

@/.macroscope/panel/rubric.md
