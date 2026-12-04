---
name: kdp-keyword-research
description: Find real Amazon long-tail search keywords (autocomplete) for a book topic and pick the 7 KDP backend keyword boxes. Use when the user asks for KDP keywords, long-tail ideas, or what readers search on Amazon.
---
# KDP keyword research

`node "${CLAUDE_PLUGIN_ROOT}/engine/keywords.js" --seed "<topic>" [--market us]` prints `demand<TAB>keyword` (top 50).
With a project: `keywords.js "<project>"` → `keywords.json/csv` (extra seeds in project.json `"seeds": [...]`).

`demand` = how often and how high Amazon suggested the phrase across ~40 probes (seed, seed + a…z, modifiers like "for kids", "large print"). Higher = more searched.

Picking the 7 backend keyword boxes:
- Each box ≤ 50 characters; long-tail phrases, not the title words repeated.
- No brand names, other authors, or claims ("bestseller", "free", "new").
- Cover different angles: audience, use, format, occasion.
Then list 3–5 sub-niches the suggestions reveal — each can be its own niche to scan.
