---
name: multi-platform-research
description: Research a book topic across many platforms at once — opens tabs on Amazon, Google Trends, Google, Etsy, Pinterest, YouTube, TikTok, Reddit, Goodreads, Barnes & Noble, eBay, Quora — and summarizes demand, seasonality and what people ask. Use when the user wants to research/validate a topic or trend beyond Amazon, or says "open tabs", "check other platforms", "is this trending".
---
# Multi-platform research

`node "${CLAUDE_PLUGIN_ROOT}/engine/research.js" --list` shows the platforms.

- **Just open the tabs** for the user to look: `research.js --topic "<topic>" [--platforms etsy,pinterest,trends] --open-only`
- **Open + read + summarize**: make a project (see the niche-research skill: `<studio>/.projects/<slug>-<market>/project.json` with `keyword`, `market`, optional `"platforms": [...]`), then `research.js "<project>"` (timeout 600000). Page texts land in `<project>/platforms/<id>.txt`; read them and summarize as the Trend Scout does (`agents/trend-scout.md`): per-platform signal table with real evidence, season, what people ask, angles, verdict.
- Default platforms: amazon, trends, google, etsy, pinterest, youtube, tiktok, reddit. Add goodreads/bn for fiction, ebay/quora on request.

Pages that need sign-in (TikTok, sometimes Pinterest/Reddit): the user's own tabs show them. If the Claude in Chrome extension tools are available, you can read those tabs in the user's Chrome (new tabs only; never sign in, post or like).
Never invent counts you did not see.
